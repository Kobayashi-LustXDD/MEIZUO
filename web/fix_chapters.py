with open('src/components/OutlineTree.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

# Step 1: Add SortableChapterItem component before main export
old1 = "export default function OutlineTree"
new1 = """function SortableChapterItem({ id, children, onClick }: { id: string; children: React.ReactNode; onClick: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };
  return (
    <div ref={setNodeRef} style={style} className="group relative flex items-center gap-1 px-3 py-1.5 text-sm cursor-pointer hover:bg-light-bg text-light-text"
      onClick={onClick}>
      <span {...attributes} {...listeners} className="text-[10px] text-light-text-secondary cursor-grab active:cursor-grabbing shrink-0">⠀</span>
      {children}
    </div>
  );
}

export default function OutlineTree"""
content = content.replace(old1, new1)

# Step 2: Replace the non-selectMode chapter rendering to use SortableChapterItem
# First, wrap with DndContext/SortableContext and use SortableChapterItem
old2 = '''{!selectMode && (
                  <div className="hidden group-hover:flex items-center gap-0.5 shrink-0 ml-1">'''

new2 = '''{!selectMode && (
                    <div className="hidden group-hover:flex items-center gap-0.5 shrink-0 ml-1">'''

# Actually this is getting too complex. Let me take a simpler approach.
# Just add a drag handle (⠿) to each chapter row and wrap in DndContext

# Find the selectMode rendering
# The non-draggable version already exists for selectMode. I need to wrap the non-selectMode path with DndContext.

# Let me find the key section:
# chapters.map starts, check if it's the sortable or non-sortable path

# Actually, let me just check for the chapter map pattern and replace its non-selectMode path

print("File read, length:", len(content))
print("Contains DndContext already:", "DndContext" in content)

# Let me find the right section by looking for the chapter map
idx = content.find("chapters.map((ch) =>")
print(f"Found chapters.map at position {idx}")

# Show surrounding context
start = max(0, idx - 100)
end = min(len(content), idx + 300)
print(content[start:end])
