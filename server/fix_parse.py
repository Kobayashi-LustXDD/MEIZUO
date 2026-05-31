import re

with open('src/services/outlineGenerator.ts', 'r', encoding='utf-8') as f:
    content = f.read()

# Replace the JSON parsing section
old = '''      parsed = JSON.parse(text.replace(\/```json|```\/g, '').trim());
      if (!parsed.volumes || !Array.isArray(parsed.volumes)) parsed.volumes = [];
    } catch { return { message: `大纲生成失败：第${batchStart + 1}-${Math.min'''  # truncated

# Let me just find and replace the parsing line
content = content.replace(
    "parsed = JSON.parse(text.replace(/```json|```/g, '').trim());",
    "parsed = JSON.parse(extractJson(text));"
)

# Add the extractJson helper function before the main function
content = content.replace(
    "export async function generateOutlineFromChapters(",
    """function extractJson(text: string): string {
  let clean = text.trim();
  const m = clean.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (m) clean = m[1].trim();
  if (!clean.startsWith('{')) { const i = clean.indexOf('{'); if (i >= 0) clean = clean.slice(i); }
  const j = clean.lastIndexOf('}'); if (j > 0) clean = clean.slice(0, j + 1);
  return clean;
}

export async function generateOutlineFromChapters("
)

with open('src/services/outlineGenerator.ts', 'w', encoding='utf-8') as f:
    f.write(content)
print('done')
