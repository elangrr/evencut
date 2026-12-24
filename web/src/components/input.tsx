type InputProps = {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  inputMode?: "decimal" | "text";
};

export function Input({ label, hint, value, onChange, inputMode = "text" }: InputProps) {
  return (
    <label className="grid gap-1">
      <span className="font-bold">{label}</span>
      {hint && <span className="text-base text-soft">{hint}</span>}
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        inputMode={inputMode}
        autoComplete="off"
        spellCheck={false}
        className="min-h-12 w-full rounded-lg border-2 border-soft bg-white px-3 caret-ben transition-colors hover:border-ink"
      />
    </label>
  );
}
