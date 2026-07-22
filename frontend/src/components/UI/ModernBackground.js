import React from 'react';
import { motion } from 'framer-motion';

// Fixed coordinates to avoid React hydration mismatches and mobile performance drops
const BLOB_CONFIGS = [
  { width: '450px', height: '450px', left: '15%', top: '20%', color: 'bg-purple-600/30', duration: 22, delay: 0 },
  { width: '500px', height: '500px', left: '60%', top: '45%', color: 'bg-rose-600/30', duration: 26, delay: 2 },
  { width: '400px', height: '400px', left: '35%', top: '70%', color: 'bg-blue-600/25', duration: 24, delay: 4 },
];

const ModernBackground = () => {
  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
      {/* Animated gradient mesh background */}
      <div className="absolute inset-0">
        <div className="absolute inset-0 bg-[#0a0a0a]" />
        <div className="absolute inset-0 bg-gradient-to-tl from-purple-900/15 via-transparent to-rose-900/15" />
      </div>

      {/* Floating geometric shapes (hidden on small mobile to preserve 60fps) */}
      <motion.div
        animate={{ 
          rotate: [0, 360],
          scale: [1, 1.05, 1]
        }}
        transition={{ 
          duration: 25, 
          repeat: Infinity, 
          ease: "linear"
        }}
        className="hidden md:block absolute top-1/4 right-1/6 w-64 h-64 opacity-10"
      >
        <div className="w-full h-full border border-blue-400/30 rounded-full">
          <div className="absolute inset-8 border border-purple-400/20 rounded-full">
            <div className="absolute inset-8 border border-cyan-400/20 rounded-full" />
          </div>
        </div>
      </motion.div>

      <motion.div
        animate={{ 
          rotate: [360, 0],
          y: [0, -15, 0]
        }}
        transition={{ 
          duration: 20, 
          repeat: Infinity, 
          ease: "easeInOut"
        }}
        className="hidden md:block absolute bottom-1/4 left-1/6 w-48 h-48 opacity-10"
      >
        <div className="w-full h-full border border-green-400/30 rounded-lg rotate-45">
          <div className="absolute inset-6 border border-yellow-400/20 rounded-lg">
            <div className="absolute inset-6 border border-red-400/20 rounded-lg" />
          </div>
        </div>
      </motion.div>

      {/* Subtle grid pattern */}
      <div className="absolute inset-0 opacity-5">
        <div 
          className="w-full h-full"
          style={{
            backgroundImage: `
              linear-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px),
              linear-gradient(90deg, rgba(255, 255, 255, 0.08) 1px, transparent 1px)
            `,
            backgroundSize: '80px 80px'
          }}
        />
      </div>

      {/* Floating orbs / blobs (Desktop only for max mobile performance) */}
      {BLOB_CONFIGS.map((blob, i) => (
        <motion.div
          key={i}
          className={`hidden md:block absolute rounded-full filter blur-[100px] opacity-30 ${blob.color}`}
          style={{
            width: blob.width,
            height: blob.height,
            left: blob.left,
            top: blob.top,
            willChange: 'transform, opacity'
          }}
          animate={{
            x: [0, 60, -40, 0],
            y: [0, -60, 40, 0],
            scale: [1, 1.1, 0.9, 1],
          }}
          transition={{
            duration: blob.duration,
            repeat: Infinity,
            delay: blob.delay,
            ease: "easeInOut",
          }}
        />
      ))}

      {/* Corner accent gradients */}
      <div className="absolute top-0 left-0 w-48 h-48 bg-gradient-to-br from-blue-500/10 to-transparent rounded-br-full" />
      <div className="absolute top-0 right-0 w-48 h-48 bg-gradient-to-bl from-purple-500/10 to-transparent rounded-bl-full" />
      <div className="absolute bottom-0 left-0 w-48 h-48 bg-gradient-to-tr from-cyan-500/10 to-transparent rounded-tr-full" />
      <div className="absolute bottom-0 right-0 w-48 h-48 bg-gradient-to-tl from-rose-500/10 to-transparent rounded-tl-full" />
    </div>
  );
};

export default ModernBackground;