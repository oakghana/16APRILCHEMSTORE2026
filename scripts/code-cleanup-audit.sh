#!/bin/bash

# Code Cleanup Audit Script
# Identifies unused components, hardcoded data, and performance issues
# Run this to find candidates for removal

echo "=== QCC CHEMSTORE Code Cleanup Audit ==="
echo ""

# 1. Find large files that might be candidates for splitting
echo "📊 LARGE FILES (potential candidates for optimization):"
find components -name "*.tsx" -size +100k -exec ls -lh {} \; | awk '{print $5, $9}' | sort -rh | head -15
echo ""

# 2. Find components with most state (useState)
echo "🔄 COMPONENTS WITH HEAVY STATE (potential optimization targets):"
grep -l "useState" components/*.tsx | while read file; do
  count=$(grep -c "useState" "$file")
  echo "$count states: $file"
done | sort -rn | head -10
echo ""

# 3. Find components with useEffect but no dependency array
echo "⚠️  POTENTIAL MEMORY LEAKS (useEffect without deps):"
grep -n "useEffect.*{" components/*.tsx | grep -v "\[\]" | grep -v "\[.*\]" | head -5
echo ""

# 4. Find hardcoded IDs and test data
echo "🔍 POTENTIAL HARDCODED DATA:"
grep -r "id.*=.*[0-9]\{3,\}" components/*.tsx | grep -v "className\|border\|width\|height" | head -10
echo ""

# 5. Find console.log statements (should be removed in production)
echo "📝 DEBUG STATEMENTS (should be removed):"
grep -r "console\.log" components/*.tsx app/*.tsx lib/*.ts | grep -v "\[v0\]" | wc -l
echo "  Found $(grep -r "console\.log" components/*.tsx app/*.tsx lib/*.ts | grep -v "\[v0\]" | wc -l) console.log statements"
echo ""

# 6. Find unused imports (basic check)
echo "📦 IMPORT ANALYSIS:"
echo "  Total components: $(ls -1 components/*.tsx 2>/dev/null | wc -l)"
echo "  Hooks usage count: $(grep -r "from.*hooks" components/*.tsx app/*.tsx | wc -l)"
echo ""

# 7. Show component count by type
echo "📁 COMPONENT BREAKDOWN:"
echo "  UI Components: $(ls -1 components/ui/*.tsx 2>/dev/null | wc -l)"
echo "  Feature Components: $(ls -1 components/*.tsx 2>/dev/null | wc -l)"
echo ""

# 8. Find duplicate component names (potential conflicts)
echo "🔀 DUPLICATE COMPONENT NAMES:"
ls components/*.tsx | sed 's/.*\///' | sed 's/\.tsx//' | sort | uniq -d
echo ""

# 9. Show files modified recently (work in progress)
echo "⏱️  RECENTLY MODIFIED FILES (last 7 days):"
find components app lib -name "*.tsx" -o -name "*.ts" | xargs ls -lt | head -10 | awk '{print $6, $7, $8, $9}'
echo ""

echo "=== Cleanup Summary ==="
echo "✅ Run this script regularly to identify optimization opportunities"
echo "✅ Use badge-utils.ts and export-utils.ts for cleaner code patterns"
echo "✅ Consider removing components not imported anywhere"
