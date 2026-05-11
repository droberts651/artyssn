// src/components/CategoryCard.tsx
import { Link } from "react-router-dom";

type Category = {
  id: number;
  name: string;
  icon: React.ReactNode;
  color: string;
  hoverColor: string;
};

const CategoryCard = ({ category }: { category: Category }) => (
  <Link
    to={`/categories/${category.name}`}
    className={`${category.color} ${category.hoverColor} rounded-lg p-4 text-center cursor-pointer transform transition-transform duration-300 hover:scale-105`}
  >
    <div className="flex flex-col items-center justify-center h-full">
      {category.icon}
      <h3 className="font-medium text-[#37474F]">{category.name}</h3>
    </div>
  </Link>
);

export default CategoryCard;
