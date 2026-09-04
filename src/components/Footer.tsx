import { Instagram } from "lucide-react";
// import { Facebook, Twitter } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuthStore } from "@/lib/auth";
import PWAInstallButton from "@/components/PWAInstallButton";

const Footer = () => {
  const { profile } = useAuthStore();
  const isArtist = profile?.role === "artist" || profile?.role === "admin";

  return (
    <footer className="bg-neutral-200">
      <div className="container-custom py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Logo and About */}
          <div className="md:col-span-1">
            <div className="flex items-center gap-2 mb-4">
              <img src="/images/logo.png" alt="Artyssn" className="h-10 w-10 rounded-full object-cover" />
              <h3 className="text-craft-navy text-xl font-bold">Artyssn</h3>
            </div>
            <p className="text-gray-600 mb-4">
              A marketplace for independent artists and the people who value what they make.
            </p>
            <PWAInstallButton />
            <div className="flex space-x-4 mt-4">
              <a
                href="https://instagram.com/artyssnmarket"
                target="_blank"
                rel="noopener noreferrer"
                className="text-craft-navy hover:text-[#4A90A4] hover:underline transition-colors"
              >
                <Instagram size={20} />
              </a>
            </div>
            {/* Facebook and Twitter — add once accounts exist
            <a href="#" className="text-craft-navy hover:text-[#4A90A4] hover:underline transition-colors">
              <Facebook size={20} />
            </a>
            <a href="#" className="text-craft-navy hover:text-[#4A90A4] hover:underline transition-colors">
              <Twitter size={20} />
            </a>
            */}
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-lg font-semibold mb-4 text-craft-navy">Quick Links</h4>
            <ul className="space-y-2">
              <li><Link to="/" className="text-gray-600 hover:text-[#4A90A4] hover:underline transition-colors">Home</Link></li>
              <li><Link to="/categories" className="text-gray-600 hover:text-[#4A90A4] hover:underline transition-colors">Browse Categories</Link></li>
              <li><Link to="/artists" className="text-gray-600 hover:text-[#4A90A4] hover:underline transition-colors">Featured Artists</Link></li>
              <li><Link to="/new-arrivals" className="text-gray-600 hover:text-[#4A90A4] hover:underline transition-colors">New Arrivals</Link></li>
              <li><Link to="/about-us" className="text-gray-600 hover:text-[#4A90A4] hover:underline transition-colors">About Us</Link></li>
            </ul>
          </div>

          {/* Support */}
          <div>
            <h4 className="text-lg font-semibold mb-4 text-craft-navy">Support</h4>
            <ul className="space-y-2">
              <li><Link to="/faq" className="text-gray-600 hover:text-[#4A90A4] hover:underline transition-colors">FAQs</Link></li>
              <li><Link to="/shipping-policy" className="text-gray-600 hover:text-[#4A90A4] hover:underline transition-colors">Shipping Policy</Link></li>
              <li><Link to="/returns-policy" className="text-gray-600 hover:text-[#4A90A4] hover:underline transition-colors">Returns & Exchanges</Link></li>
              <li><Link to="/contact-us" className="text-gray-600 hover:text-[#4A90A4] hover:underline transition-colors">Contact Us</Link></li>
              <li><Link to="/privacy-policy" className="text-gray-600 hover:text-[#4A90A4] hover:underline transition-colors">Privacy Policy</Link></li>
              <li><Link to="/terms-of-service" className="text-gray-600 hover:text-[#4A90A4] hover:underline transition-colors">Terms of Service</Link></li>
            </ul>
          </div>

          {/* For Artists */}
          <div>
            <h4 className="text-lg font-semibold mb-4 text-craft-navy">For Artists</h4>
            <ul className="space-y-2">
              <li><Link to="/artist/sell" className="text-gray-600 hover:text-[#4A90A4] hover:underline transition-colors">Sell on Artyssn</Link></li>
              {/* <li><Link to="/artist/success-stories" className="text-gray-600 hover:text-[#4A90A4] hover:underline transition-colors">Success Stories</Link></li> */}
              {isArtist && (
                <li><Link to="/artist/agreement" className="text-gray-600 hover:text-[#4A90A4] hover:underline transition-colors">Artist Agreement</Link></li>
              )}
            </ul>
          </div>
        </div>

        <div className="border-t border-gray-200 mt-12 pt-8 text-center text-gray-600 text-sm">
          <p>&copy; {new Date().getFullYear()} Artyssn. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
