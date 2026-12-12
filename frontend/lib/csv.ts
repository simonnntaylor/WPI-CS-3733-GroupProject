// Reads the CSV file for the Upload Category Items use case.
// Used by app/organization/page.tsx (the "Upload CSV" button).
//
// Each line of the file is one category item:   name, low price, high price
// e.g.   X1,5,10
//        X2,$3.50,$8
// A header line like "name,low,high" is skipped, so the template users
// download (public/category-items-template.csv, which is just the headings
// "Item Name,Low Price ($),High Price ($)") can be filled in and uploaded.

// One item from the file, in the shape the uploadCategoryItems lambda wants.
export type CsvCategoryItem = {
  name: string;
  lowPrice: number;
  highPrice: number;
};

// Turns the text of a CSV file into a list of items.
// If something in the file is wrong, it throws an Error with a message the
// page can show, like "Line 2 has a price that isn't a number".
export function parseCategoryItemsCsv(text: string): CsvCategoryItem[] {
  // 1. Split the file into lines and skip blank ones.
  //    (\r?\n handles files saved on Windows, which end lines with \r\n.)
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");

  // 2. Turn each line into { name, lowPrice, highPrice }.
  const items: CsvCategoryItem[] = [];
  for (let i = 0; i < lines.length; i++) {
    // Split on commas, then remove spaces, quotes and $ signs from each part.
    const parts = lines[i].split(",").map((part) => part.trim().replace(/["$]/g, ""));
    if (parts.length < 3) {
      throw new Error(`Line ${i + 1} should be: name, low price, high price`);
    }

    // Use the last 3 columns, so an extra column in front (like the
    // category) doesn't break anything. .at(-1) means "the last one".
    const name = parts.at(-3) ?? "";
    const lowText = parts.at(-2) ?? "";
    const highText = parts.at(-1) ?? "";
    const lowPrice = Number(lowText);
    const highPrice = Number(highText);

    // A blank price would turn into 0, so count it as "not a number" too.
    if (lowText === "" || highText === "" || Number.isNaN(lowPrice) || Number.isNaN(highPrice)) {
      if (i === 0) continue; // first line is a header, like "name,low,high"
      throw new Error(`Line ${i + 1} has a price that isn't a number`);
    }
    items.push({ name, lowPrice, highPrice });
  }

  // 3. A file with only a header (or nothing) has no items to upload.
  if (items.length === 0) {
    throw new Error("No items found in the file");
  }
  return items;
}
