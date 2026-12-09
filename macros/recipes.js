// Per-serving macros taken from the Drive recipe docs (Bulking Bakes, Healthy Snacks, Meals).
// Where a doc gives both "as claimed" and "recalculated", the recalculated figure is used.
// Format: [name, serving label, kcal, protein, fat, carbs, doc]
window.RECIPES = [
  // Bulking Bakes
  ["Banana PB Protein Oat Bars", "bar", 218, 14, 5, 26, "Bulking Bakes"],
  ["Lighter PB Banana Bread Brownies", "bar", 235, 15, 9, 22, "Bulking Bakes"],
  ["Egg-Free Protein Baked Oats", "portion", 470, 36, 8, 62, "Bulking Bakes"],
  ["Egg-Free PB2 Banana Blondies", "square", 175, 11, 6, 19, "Bulking Bakes"],
  ["Egg-Free Choc Mug Cake (banana)", "mug", 275, 30, 6, 23, "Bulking Bakes"],
  ["Egg-Free Choc Mug Cake (PB)", "mug", 330, 34, 14, 17, "Bulking Bakes"],
  ["No-Bake Choc PB Protein Bars", "bar", 180, 15, 8, 11, "Bulking Bakes"],
  ["PB Banana Creami Pint", "pint", 605, 48, 22, 55, "Bulking Bakes"],
  ["PB Banana Creami Pint + granola", "pint", 735, 54, 25, 74, "Bulking Bakes"],
  ["Chocolate Oat Creami Pint", "pint", 510, 42, 12.5, 58, "Bulking Bakes"],
  ["Chocolate Oat Creami Pint + chips", "pint", 630, 44, 21, 65, "Bulking Bakes"],
  ["Cookie Dough Creami Pint", "pint", 680, 45, 30.5, 60, "Bulking Bakes"],
  ["Fudgy Egg Protein Brownies", "brownie", 188, 12, 9, 13.5, "Bulking Bakes"],
  ["Egg Protein Pancake Traybake", "square", 196, 15, 5.5, 21, "Bulking Bakes"],
  ["Single-Serve Egg Baked Oats", "portion", 490, 41, 13, 49, "Bulking Bakes"],
  ["Single-Serve Egg Baked Oats + chips", "portion", 575, 42, 19, 54, "Bulking Bakes"],
  ["Spare-Yolk Choc Chip Cookie Bars", "bar", 168, 9.5, 8, 13, "Bulking Bakes"],
  // Healthy Snacks
  ["3-Ingredient Protein Cookies", "cookie", 265, 9, 19, 20, "Healthy Snacks"],
  ["Lower-Fat Protein Cookies", "cookie", 158, 10.5, 5, 19, "Healthy Snacks"],
  ["No-Bake PB Cup Cheesecake", "serving", 265, 28, 8.5, 17, "Healthy Snacks"],
  ["Crumbl-Style Cookie Pie", "slice", 109, 6.8, 5.4, 7, "Healthy Snacks"],
  ["No-Bake Protein Brookie Slice", "slice", 248, 9.5, 14, 24, "Healthy Snacks"],
  ["Oreo Cream Cake Bowl", "bowl", 390, 52, 6, 35, "Healthy Snacks"],
  ["Protein Banana Bread (lower-fat, made 5 Sep)", "slice", 150, 8.8, 5.1, 18.5, "Healthy Snacks"],
  ["Tollhouse Protein Cookies", "cookie", 54, 4, 3, 1, "Healthy Snacks"],
  ["Cottage Cheese Chocolate Bites", "piece", 67, 3.8, 2.5, 7, "Healthy Snacks"],
  ["Crumbl-Style Cookie Brookie", "slice", 115, 10, 2, 14, "Healthy Snacks"],
  ["Choc Chip Cookie Cake", "slice", 139, 14, 5.3, 7, "Healthy Snacks"],
  ["Choc Cheesecake Fluff", "serving", 275, 16.5, 15, 10, "Healthy Snacks"],
  ["Creamy Chocolate Protein Pudding", "serving", 192, 27, 6.5, 7.5, "Healthy Snacks"],
  ["Fudgy Choc Cheesecake (as published)", "slice", 201, 12.8, 4.3, 31, "Healthy Snacks"],
  ["Fudgy Choc Cheesecake (pantry-adapted)", "slice", 157, 13, 4.3, 23, "Healthy Snacks"],
  // Meals
  ["Creamy Gochujang Chicken Pasta", "tub", 440, 43, 4, 58, "Meals"]
].map((r, i) => ({
  id: "rcp" + i, kind: "serving", name: r[0], label: r[1],
  kcal: r[2], p: r[3], f: r[4], c: r[5], doc: r[6], src: "recipe"
}));
