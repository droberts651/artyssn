import { categories } from "@/data/categories";
import CategoryList from "./CategoryList";

const FeaturedCategories = () => (
  <section className="py-8 px-4 sm:px-8 bg-craft-sage">
    <h2 className="text-xl sm:text-2xl font-bold mb-6 text-accent">Featured Categories</h2>
    <CategoryList categories={categories} />
  </section>
);

export default FeaturedCategories;
