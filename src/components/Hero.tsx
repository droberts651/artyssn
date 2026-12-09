import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Parallax } from 'react-scroll-parallax';
import { supabase } from '@/lib/supabaseClient';
import { useArtistSignupMode } from '@/hooks/useArtistSignupMode';

type HeroImageData = {
  url: string;
  attribution_name: string | null;
  attribution_url: string | null;
};

const getRandomTransform = () => {
  const x = (Math.random() - 0.5) * 20; // small shifts
  const y = (Math.random() - 0.5) * 20;
  const scale = 1 + Math.random() * 0.02;
  return { x, y, scale };
};

const Hero = () => {
  const { mode } = useArtistSignupMode();
  const [images, setImages] = useState<HeroImageData[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [prevIndex, setPrevIndex] = useState<number | null>(null);
  const [motionVariants, setMotionVariants] = useState({
    initial: { opacity: 0, scale: 1.05, x: 0, y: 0, filter: 'blur(8px)' },
    animate: { opacity: 1, scale: 1, x: 0, y: 0, filter: 'blur(0px)' },
  });

  useEffect(() => {
    supabase
      .from('hero_images')
      .select('url, attribution_name, attribution_url')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .then(({ data }) => {
        if (data && data.length > 0) {
          setImages(data as HeroImageData[]);
        }
      });
  }, []);

  useEffect(() => {
    if (images.length < 2) return;

    const interval = setInterval(() => {
      setPrevIndex(currentIndex);
      setCurrentIndex((prev) => (prev + 1) % images.length);

      const randomTransform = getRandomTransform();
      setMotionVariants({
        initial: {
          opacity: 0,
          scale: randomTransform.scale,
          x: randomTransform.x,
          y: randomTransform.y,
          filter: 'blur(8px)', // blurred at start
        },
        animate: {
          opacity: 1,
          scale: 1,
          x: 0,
          y: 0,
          filter: 'blur(0px)', // sharp after
        },
      });
    }, 20000);

    return () => clearInterval(interval);
  }, [currentIndex, images.length]);

  if (images.length === 0) {
    return (
      <section className="relative h-[500px] flex items-center justify-start overflow-hidden bg-craft-slateblue">
        <div className="absolute inset-0 bg-craft-slateblue z-0" />

        <div className="relative z-20 text-white w-full px-6 md:px-12 -mt-60">
          <Parallax speed={-5}>
            <div className="w-full">
              <h1
                className="font-inter font-bold mb-4 text-[clamp(5rem,10vw+1rem,12rem)] leading-[1.1]"
                style={{ textShadow: '4px 6px 10px rgba(0, 0, 0, 0.75)' }}
              >
                Artyssn
              </h1>
            </div>
          </Parallax>
        </div>

        <p className="absolute bottom-6 left-6 md:left-12 z-20 text-fluid-small text-white">
          {mode === "open" ? "Artist signup is open. " : "Currently accepting "}
          <Link to={mode === "open" ? "/auth?role=artist" : "/artist/sell"} className="underline hover:text-white/80 transition-colors">
            {mode === "open" ? "Create your shop" : "artisan applications"}
          </Link>
        </p>
      </section>
    );
  }

  return (
    <section className="relative h-[500px] flex items-center justify-start overflow-hidden bg-craft-slateblue">
      {/* Base background */}
      <div className="absolute inset-0 bg-craft-slateblue z-0" />

      {/* Previous Image */}
      {prevIndex !== null && (
        <motion.div
          key={`prev-${prevIndex}`}
          initial={{ opacity: 1, scale: 1, x: 0, y: 0, filter: 'blur(0px)' }}
          animate={{ opacity: 0, scale: 1.05 }}
          transition={{ duration: 2 }}
          className="absolute inset-0 bg-cover bg-center z-0"
          style={{
            backgroundImage: `url(${images[prevIndex].url})`,
            mixBlendMode: 'overlay',
          }}
        />
      )}

      {/* Current Image */}
      <motion.div
        key={`current-${currentIndex}`}
        initial={motionVariants.initial}
        animate={motionVariants.animate}
        transition={{ duration: 2 }}
        className="absolute inset-0 bg-cover bg-center z-0"
        style={{
          backgroundImage: `url(${images[currentIndex].url})`,
        }}
      />

      {/* Overlay */}
      <div className="absolute inset-0 bg-black/40 z-10" />

      {/* Content */}
      <div className="relative z-20 text-white w-full px-6 md:px-12 -mt-60">
        <Parallax speed={-5}>
          <div className="w-full">
           <h1
  className="font-inter font-bold mb-4 text-[clamp(5rem,10vw+1rem,12rem)] leading-[1.1]"
style={{ textShadow: '4px 6px 10px rgba(0, 0, 0, 0.75)' }}

>
  Artyssn
</h1>
          </div>
        </Parallax>
      </div>

      {/* Artist signup callout — pinned to the bottom of the hero */}
      <p className="absolute bottom-6 right-6 md:right-12 z-20 text-fluid-small text-white">
        {mode === "open" ? "Artist signup is open. " : "Currently accepting new "}
        <Link to={mode === "open" ? "/auth?role=artist" : "/artist/sell"} className="underline hover:text-white/80 transition-colors">
          {mode === "open" ? "Create your shop" : "artisan applications"}
        </Link>
      </p>

      {/* Photo credit — only shown if attribution_name is set */}
      {images[currentIndex]?.attribution_name && (
        <div className="absolute bottom-4 right-4 z-20">
          {images[currentIndex].attribution_url ? (
            <Link
              to={images[currentIndex].attribution_url!}
              className="text-white/40 text-[10px] hover:text-white/60 transition-colors"
            >
              Photo: {images[currentIndex].attribution_name}
            </Link>
          ) : (
            <p className="text-white/40 text-[10px]">
              Photo: {images[currentIndex].attribution_name}
            </p>
          )}
        </div>
      )}
    </section>
  );
};

export default Hero;
