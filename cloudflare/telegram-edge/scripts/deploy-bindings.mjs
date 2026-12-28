export function withOptionalBindings(baseInventories, optionalBindings) {
  return baseInventories.flatMap((inventory) => [
    inventory.map(([name, type]) => [name, type]),
    ...optionalBindings.map((binding) => [
      ...inventory.map(([name, type]) => [name, type]),
      [binding[0], binding[1]],
    ]),
  ]);
}

export function assertBindings(bindings, label, expectedInventories) {
  const actual = (bindings || []).map(({ name, type }) => [name, type].join(":")).sort();
  const matches = expectedInventories.some((expectedPairs) => {
    const expected = expectedPairs.map(([name, type]) => `${name}:${type}`).sort();
    return JSON.stringify(actual) === JSON.stringify(expected);
  });
  if (!matches) {
    throw new Error(`${label}: Worker binding inventory changed; deployment stopped safely.`);
  }
}

export function assertOptionalDnsHostnameBinding(bindings, name) {
  const matches = (bindings || []).filter((binding) => binding?.name === name);
  if (matches.length === 0) return false;
  if (matches.length !== 1 || matches[0].type !== "plain_text") {
    throw new Error(`${name} must be configured once as a plain_text Worker binding.`);
  }
  const value = matches[0].text;
  if (
    typeof value !== "string" ||
    value !== value.trim() ||
    value !== value.toLowerCase() ||
    !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,63}$/.test(value)
  ) {
    throw new Error(`${name} must be a canonical lowercase DNS hostname without a port or path.`);
  }
  return true;
}
