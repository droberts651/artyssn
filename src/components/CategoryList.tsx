import React from 'react';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { categories } from '@/data/categories';
import * as Icons from 'lucide-react'; // Import everything as a map

interface Category {
  id: string;
  name: string;
  icon?: string;
}

const CategoryList: React.FC = () => {
  return (
    <div className="flex flex-wrap gap-2">
      {categories.map((category) => {
        const LucideIcon = category.icon
          ? (Icons as unknown as Record<string, React.ComponentType<{ className?: string }>>)[category.icon]
          : null;

        return (
          <Button asChild key={category.id} variant="outline"
  className="bg-craft-sage hover:bg-accent/20 text-craft-cream border-craft-slateblue">
            <Link to={`/category/${category.id}`}>
              {LucideIcon && <LucideIcon className="w-4 h-4" />}
              {category.name}
            </Link>
          </Button>
        );
      })}
    </div>
  );
};

export default CategoryList;
