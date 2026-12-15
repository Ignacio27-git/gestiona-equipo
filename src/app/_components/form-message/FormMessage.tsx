type FormMessageProps = {
  error?: string | null;
  notice?: string | null;
};

/** An error is announced as an alert, a confirmation as a status; neither relies on colour alone. */
export function FormMessage({ error, notice }: FormMessageProps) {
  if (error) {
    return (
      <p role="alert" className="type-body border-l-4 border-magnet bg-board-2 px-3 py-2">
        {error}
      </p>
    );
  }
  if (notice) {
    return (
      <p role="status" className="type-body border-l-4 border-line-strong bg-board-2 px-3 py-2">
        {notice}
      </p>
    );
  }
  return null;
}
