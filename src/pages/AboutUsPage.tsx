import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Link } from "react-router-dom";
import { Heart, Leaf, Users } from "lucide-react";

const AboutUsPage = () => {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow bg-neutral-200">

        {/* Hero */}
        <div className="bg-[#4A90A4] text-white py-16">
          <div className="container-custom text-center">
            <h1 className="text-4xl md:text-5xl font-bold mb-4">About Artyssn</h1>
            <p className="text-white/80 text-lg max-w-2xl mx-auto">
              A marketplace built around makers where every item has a story, a pair of hands, and a person behind it.
            </p>
          </div>
        </div>

        <div className="container-custom py-14 space-y-16">

          {/* Our Story */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-10 items-center">
            <div>
              <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">Our Story</h2>
              <p className="text-gray-600 mb-4">
                Artyssn was founded in 2026 with a simple belief: handmade things matter. Not just as objects, but as proof that someone spent time, learned a skill, and made something with their hands that didn't exist before.
              </p>
              <p className="text-gray-600 mb-4">
                Artisans have always struggled with the gap between making things and reaching people who want them. Big platforms designed for high-volume sellers don't fit the rhythm of a small studio. We built Artyssn to close that gap — a place that takes the work seriously and makes it easier to share.
              </p>
              <p className="text-gray-600">
                We're a small team with a lot of respect for craft, and we're building this alongside the artists who use it.
              </p>
            </div>
            <div className="rounded-xl overflow-hidden h-72 md:h-auto shadow-md">
              <img
                src="https://images.unsplash.com/photo-1605902346554-7169ecfe7b79?ixlib=rb-4.0.3&auto=format&fit=crop&w=2670&q=80"
                alt="Artisan workshop"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Core Values */}
          <div>
            <h2 className="text-2xl font-semibold text-[#4A90A4] mb-2">What We Stand For</h2>
            <p className="text-gray-700 mb-8">Three ideas that shape every decision we make.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              <div className="bg-[#D1E8E2] p-6 rounded-xl">
                <Heart size={28} className="text-[#4A90A4] mb-3" />
                <h3 className="text-lg font-semibold text-[#4A90A4] mb-2">Artist-First</h3>
                <p className="text-gray-600 text-sm">
                  Artists set their own prices, keep 85% of every sale, and own their story. The platform exists to support them — not the other way around.
                </p>
              </div>
              <div className="bg-[#F1F8E9] p-6 rounded-xl">
                <Leaf size={28} className="text-[#4A90A4] mb-3" />
                <h3 className="text-lg font-semibold text-[#4A90A4] mb-2">Sustainability</h3>
                <p className="text-gray-600 text-sm">
                  Small-batch, handmade production is inherently more sustainable than mass manufacturing. We champion things made to last.
                </p>
              </div>
              <div className="bg-[#FFF8E7] p-6 rounded-xl">
                <Users size={28} className="text-[#4A90A4] mb-3" />
                <h3 className="text-lg font-semibold text-[#4A90A4] mb-2">Community</h3>
                <p className="text-gray-600 text-sm">
                  Buyers and makers who value quality over convenience. A place where the person behind the work is as important as the work itself.
                </p>
              </div>
            </div>
          </div>

          {/* AI Transparency */}
          {/* Sustainability */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-10 items-center">
            <div className="rounded-xl overflow-hidden h-72 md:h-auto shadow-md order-2 md:order-1">
              <img
                src="https://images.unsplash.com/photo-1558618666-fcd25c85cd64?ixlib=rb-4.0.3&auto=format&fit=crop&w=2670&q=80"
                alt="Handmade ceramics"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="order-1 md:order-2">
              <div className="flex items-center gap-2 mb-4">
                <Leaf size={20} className="text-[#4A90A4]" />
                <h2 className="text-2xl font-semibold text-[#4A90A4]">Made to Last</h2>
              </div>
              <p className="text-gray-600 mb-4">
                There's a sustainability argument baked into handmade goods that doesn't get talked about enough. When someone spends weeks making a ceramic bowl or a leather bag, they make it to last — not to be replaced in six months.
              </p>
              <p className="text-gray-600 mb-4">
                Small-batch production means less waste. Local makers mean shorter supply chains. Materials chosen by hand mean more thought goes into what's used. None of this is perfect, but it's meaningfully different from fast, disposable consumer goods.
              </p>
              <p className="text-gray-600">
                We encourage artists to share their process and materials. Buyers who care about where things come from deserve to know.
              </p>
            </div>
          </div>

          {/* Join CTA */}
          <div className="bg-[#4A90A4] rounded-2xl p-10 text-white text-center">
            <h2 className="text-2xl font-semibold mb-3">Join the Artyssn Community</h2>
            <p className="text-white/80 max-w-xl mx-auto mb-8">
              Whether you make things with your hands or you're looking for something made with care — this place is for you.
            </p>
            <div className="flex flex-wrap gap-4 justify-center">
              <Link
                to="/artists"
                className="bg-white text-[#4A90A4] font-medium px-6 py-2.5 rounded-lg hover:bg-white/90 transition-colors"
              >
                Meet Our Artists
              </Link>
              <Link
                to="/artist/sell"
                className="border border-white text-white font-medium px-6 py-2.5 rounded-lg hover:bg-white/10 transition-colors"
              >
                Sell on Artyssn
              </Link>
              <Link
                to="/contact-us"
                className="border border-white text-white font-medium px-6 py-2.5 rounded-lg hover:bg-white/10 transition-colors"
              >
                Get in Touch
              </Link>
            </div>
          </div>

        </div>
      </main>
      <Footer />
    </div>
  );
};

export default AboutUsPage;

