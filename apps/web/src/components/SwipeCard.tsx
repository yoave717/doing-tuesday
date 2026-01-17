'use client';

import { useState, useRef, useEffect } from 'react';
import type { CardData } from '@/lib/api';

interface SwipeCardProps {
  card: CardData;
  onSwipe: (direction: 'left' | 'right' | 'super' | 'veto') => void;
  isActive: boolean;
}

const SWIPE_THRESHOLD = 100;
const ROTATION_FACTOR = 0.1;

export function SwipeCard({ card, onSwipe, isActive }: SwipeCardProps) {
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [exitAnimation, setExitAnimation] = useState<'left' | 'right' | null>(null);
  const startPosRef = useRef({ x: 0, y: 0 });
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isActive) {
      setPosition({ x: 0, y: 0 });
      setExitAnimation(null);
    }
  }, [isActive]);

  const handleStart = (clientX: number, clientY: number) => {
    if (!isActive) return;
    setIsDragging(true);
    startPosRef.current = { x: clientX, y: clientY };
  };

  const handleMove = (clientX: number, clientY: number) => {
    if (!isDragging || !isActive) return;
    const deltaX = clientX - startPosRef.current.x;
    const deltaY = clientY - startPosRef.current.y;
    setPosition({ x: deltaX, y: deltaY });
  };

  const handleEnd = () => {
    if (!isDragging || !isActive) return;
    setIsDragging(false);

    if (position.x > SWIPE_THRESHOLD) {
      setExitAnimation('right');
      setTimeout(() => onSwipe('right'), 200);
    } else if (position.x < -SWIPE_THRESHOLD) {
      setExitAnimation('left');
      setTimeout(() => onSwipe('left'), 200);
    } else {
      setPosition({ x: 0, y: 0 });
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    handleStart(e.clientX, e.clientY);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    handleMove(e.clientX, e.clientY);
  };

  const handleMouseUp = () => {
    handleEnd();
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    handleStart(touch.clientX, touch.clientY);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    handleMove(touch.clientX, touch.clientY);
  };

  const handleTouchEnd = () => {
    handleEnd();
  };

  const rotation = position.x * ROTATION_FACTOR;
  const opacity = exitAnimation ? 0 : 1;

  const getSwipeIndicator = () => {
    if (position.x > SWIPE_THRESHOLD / 2) {
      return (
        <div className="absolute top-8 left-8 bg-green-500 text-white px-4 py-2 rounded-lg font-bold text-xl transform -rotate-12 border-4 border-green-600">
          YES!
        </div>
      );
    }
    if (position.x < -SWIPE_THRESHOLD / 2) {
      return (
        <div className="absolute top-8 right-8 bg-red-500 text-white px-4 py-2 rounded-lg font-bold text-xl transform rotate-12 border-4 border-red-600">
          NOPE
        </div>
      );
    }
    return null;
  };

  const typeColors: Record<string, string> = {
    vibe: 'from-purple-500 to-indigo-600',
    destination: 'from-blue-500 to-cyan-600',
    attraction: 'from-orange-500 to-amber-600',
    constraint: 'from-gray-500 to-slate-600',
  };

  const typeLabels: Record<string, string> = {
    vibe: 'Vibe',
    destination: 'Destination',
    attraction: 'Attraction',
    constraint: 'Travel Style',
  };

  return (
    <div
      ref={cardRef}
      className={`absolute w-full max-w-sm bg-white rounded-2xl card-shadow cursor-grab active:cursor-grabbing overflow-hidden ${
        exitAnimation === 'left' ? 'animate-swipe-left' :
        exitAnimation === 'right' ? 'animate-swipe-right' :
        isActive ? 'animate-fade-in' : ''
      }`}
      style={{
        transform: `translateX(${position.x}px) translateY(${position.y}px) rotate(${rotation}deg)`,
        opacity,
        transition: isDragging ? 'none' : 'transform 0.3s ease-out, opacity 0.3s ease-out',
        zIndex: isActive ? 10 : 1,
      }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Card Header */}
      <div className={`h-40 bg-gradient-to-br ${typeColors[card.type]} flex items-center justify-center relative`}>
        <span className="absolute top-4 left-4 bg-white/20 backdrop-blur-sm px-3 py-1 rounded-full text-white text-sm font-medium">
          {typeLabels[card.type]}
        </span>
        <h2 className="text-2xl font-bold text-white text-center px-4">
          {card.title}
        </h2>
        {getSwipeIndicator()}
      </div>

      {/* Card Content */}
      <div className="p-6">
        <p className="text-gray-600 mb-4">{card.description}</p>

        {/* Tags */}
        <div className="flex flex-wrap gap-2">
          {card.tags.map((tag) => (
            <span
              key={tag}
              className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-sm"
            >
              {tag}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

interface SwipeButtonsProps {
  onSwipe: (direction: 'left' | 'right' | 'super' | 'veto') => void;
  disabled?: boolean;
}

export function SwipeButtons({ onSwipe, disabled }: SwipeButtonsProps) {
  return (
    <div className="flex items-center justify-center gap-4 mt-8">
      <button
        onClick={() => onSwipe('veto')}
        disabled={disabled}
        className="w-14 h-14 rounded-full bg-gray-900 text-white flex items-center justify-center shadow-lg hover:scale-110 transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
        title="Hard No (Veto)"
      >
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
        </svg>
      </button>

      <button
        onClick={() => onSwipe('left')}
        disabled={disabled}
        className="w-16 h-16 rounded-full bg-red-500 text-white flex items-center justify-center shadow-lg hover:scale-110 transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
        title="No"
      >
        <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>

      <button
        onClick={() => onSwipe('right')}
        disabled={disabled}
        className="w-16 h-16 rounded-full bg-green-500 text-white flex items-center justify-center shadow-lg hover:scale-110 transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
        title="Yes"
      >
        <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
        </svg>
      </button>

      <button
        onClick={() => onSwipe('super')}
        disabled={disabled}
        className="w-14 h-14 rounded-full bg-amber-400 text-white flex items-center justify-center shadow-lg hover:scale-110 transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
        title="Super Like"
      >
        <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
        </svg>
      </button>
    </div>
  );
}
