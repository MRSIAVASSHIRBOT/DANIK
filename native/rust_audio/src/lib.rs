use numpy::ndarray::Array2;
use numpy::{IntoPyArray, PyArray2, PyReadonlyArray2};
use pyo3::exceptions::PyValueError;
use pyo3::prelude::*;
use std::f64::consts::TAU;

const BASE_RING_SIZE: usize = 64;

fn delayed_sample(ring: &[f64; BASE_RING_SIZE], current: usize, delay: f64) -> f64 {
    let source_position = current as f64 - delay;
    let lower = source_position.floor() as isize;
    let fraction = source_position - lower as f64;
    let upper = lower + 1;

    let lower_value = if lower >= 0 && (lower as usize) <= current {
        ring[(lower as usize) % BASE_RING_SIZE]
    } else {
        0.0
    };
    let upper_value = if upper >= 0 && (upper as usize) <= current {
        ring[(upper as usize) % BASE_RING_SIZE]
    } else {
        0.0
    };

    lower_value * (1.0 - fraction) + upper_value * fraction
}

fn render(
    input: &[f32],
    frames: usize,
    channels: usize,
    sample_rate: usize,
    rotation_seconds: f64,
    wet: f64,
) -> Vec<f32> {
    let max_itd_samples = 0.00065 * sample_rate as f64;
    let delay_a = ((sample_rate as f64 * 0.037) as usize).max(1);
    let delay_b = ((sample_rate as f64 * 0.061) as usize).max(1);
    let echo_ring_size = delay_b + 1;

    let mut base_left = [0.0_f64; BASE_RING_SIZE];
    let mut base_right = [0.0_f64; BASE_RING_SIZE];
    let mut previous_left = vec![0.0_f64; echo_ring_size];
    let mut previous_right = vec![0.0_f64; echo_ring_size];
    let mut output = vec![0.0_f32; frames * 2];
    let mut peak = 0.0_f32;

    for index in 0..frames {
        let input_offset = index * channels;
        let source_left = input[input_offset];
        let source_right = if channels == 2 {
            input[input_offset + 1]
        } else {
            source_left
        };

        // Preserve the existing NumPy implementation's float32 mid/side mix.
        let (mono, side) = if channels == 1 {
            (source_left.clamp(-1.0, 1.0), 0.0_f32)
        } else {
            (
                ((source_left + source_right) * 0.5).clamp(-1.0, 1.0),
                ((source_left - source_right) * 0.5).clamp(-1.0, 1.0),
            )
        };

        let time_seconds = index as f64 / sample_rate as f64;
        let pan = (TAU * time_seconds / rotation_seconds).sin();
        let magnitude = pan.abs();
        let left_gain = ((1.0 - pan) * 0.5).sqrt();
        let right_gain = ((1.0 + pan) * 0.5).sqrt();

        let left_base = mono as f64 * left_gain + side as f64 * 0.5;
        let right_base = mono as f64 * right_gain - side as f64 * 0.5;

        // The NumPy delay helper stores its sampled source values in float32 arrays.
        base_left[index % BASE_RING_SIZE] = left_base as f32 as f64;
        base_right[index % BASE_RING_SIZE] = right_base as f32 as f64;

        let mut left = delayed_sample(
            &base_left,
            index,
            pan.max(0.0) * max_itd_samples,
        );
        let mut right = delayed_sample(
            &base_right,
            index,
            (-pan).max(0.0) * max_itd_samples,
        );

        let far_attenuation = 1.0 - 0.30 * magnitude;
        if pan > 0.0 {
            left *= far_attenuation;
        }
        if pan < 0.0 {
            right *= far_attenuation;
        }

        // Keep only the history needed by the two short cross-channel reflections.
        let echo_position = index % echo_ring_size;
        previous_left[echo_position] = left;
        previous_right[echo_position] = right;

        if wet > 0.0 {
            let reflected_left = if index >= delay_a {
                previous_right[(index - delay_a) % echo_ring_size] * (wet * 0.55)
            } else {
                0.0
            } + if index >= delay_b {
                previous_left[(index - delay_b) % echo_ring_size] * (wet * 0.25)
            } else {
                0.0
            };

            let reflected_right = if index >= delay_a {
                previous_left[(index - delay_a) % echo_ring_size] * (wet * 0.55)
            } else {
                0.0
            } + if index >= delay_b {
                previous_right[(index - delay_b) % echo_ring_size] * (wet * 0.25)
            } else {
                0.0
            };

            left += reflected_left;
            right += reflected_right;
        }

        let left_f32 = left as f32;
        let right_f32 = right as f32;
        output[index * 2] = left_f32;
        output[index * 2 + 1] = right_f32;
        peak = peak.max(left_f32.abs()).max(right_f32.abs());
    }

    // Match the reference path: cast to float32, measure peak, then normalize.
    if peak > 0.98 {
        let scale = 0.98_f32 / peak;
        for sample in &mut output {
            *sample = (*sample * scale).clamp(-1.0, 1.0);
        }
    }

    output
}

#[pyfunction]
fn render_spatial_audio<'py>(
    py: Python<'py>,
    samples: PyReadonlyArray2<'py, f32>,
    sample_rate: usize,
    rotation_seconds: f64,
    wet: f64,
) -> PyResult<Bound<'py, PyArray2<f32>>> {
    if !(8000..=48000).contains(&sample_rate) {
        return Err(PyValueError::new_err(
            "sample_rate must be between 8000 and 48000",
        ));
    }
    if !rotation_seconds.is_finite() || !(0.5..=120.0).contains(&rotation_seconds) {
        return Err(PyValueError::new_err(
            "rotation_seconds must be finite and between 0.5 and 120",
        ));
    }
    if !wet.is_finite() || !(0.0..=0.35).contains(&wet) {
        return Err(PyValueError::new_err("wet must be between 0 and 0.35"));
    }

    let view = samples.as_array();
    let shape = view.shape();
    if shape.len() != 2 || shape[0] == 0 || !matches!(shape[1], 1 | 2) {
        return Err(PyValueError::new_err(
            "samples must be a non-empty mono or stereo float32 array",
        ));
    }
    let frames = shape[0];
    let channels = shape[1];
    let input = view.as_slice().ok_or_else(|| {
        PyValueError::new_err("samples must be C-contiguous; use numpy.ascontiguousarray")
    })?;
    if input.iter().any(|sample| !sample.is_finite()) {
        return Err(PyValueError::new_err("samples must contain only finite values"));
    }

    let output = render(
        input,
        frames,
        channels,
        sample_rate,
        rotation_seconds,
        wet,
    );
    let array = Array2::from_shape_vec((frames, 2), output)
        .map_err(|_| PyValueError::new_err("could not construct stereo output"))?;
    Ok(array.into_pyarray(py))
}

#[pymodule]
fn _native(module: &Bound<'_, PyModule>) -> PyResult<()> {
    module.add_function(wrap_pyfunction!(render_spatial_audio, module)?)?;
    Ok(())
}
