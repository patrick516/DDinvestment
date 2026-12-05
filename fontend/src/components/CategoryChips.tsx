type Props = {
  categories: string[];
  // The chosen category. "" means All
  value: string;
  onChange: (category: string) => void;
};

// A scrolling row of category buttons for filtering a list
export default function CategoryChips({ categories, value, onChange }: Props) {
  // With only one category there is nothing to filter
  if (categories.length < 2) return null;
  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {["", ...categories].map((c) => (
        <button
          key={c || "all"}
          type="button"
          onClick={() => onChange(c)}
          className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition ${value === c ? "bg-primary text-primary-foreground" : "glass !rounded-full"}`}
        >
          {c || "All"}
        </button>
      ))}
    </div>
  );
}
