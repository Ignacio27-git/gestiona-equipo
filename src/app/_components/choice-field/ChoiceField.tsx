type ChoiceFieldProps = {
  name: string;
  legend: string;
  options: readonly { id: string; label: string }[];
  /** Falls back to the first option. */
  defaultValue?: string;
};

/** A group of radios, one per option, each a 56px target; the checked one gets a heavier border. */
export function ChoiceField({ name, legend, options, defaultValue }: ChoiceFieldProps) {
  const selected = options.some((option) => option.id === defaultValue) ? defaultValue : options[0]?.id;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="type-label mb-1.5 text-ink-2">{legend}</legend>
      {options.map((option) => (
        <label
          key={option.id}
          className="type-body flex min-h-14 cursor-pointer items-center gap-3 rounded-md border-2 border-line-strong bg-board px-3 has-checked:border-ink has-checked:bg-board-2"
        >
          <input type="radio" name={name} value={option.id} defaultChecked={option.id === selected} className="size-5 accent-primary" />
          <span>{option.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
