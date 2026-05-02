import React, { useEffect, useState, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, where, getDocs, orderBy } from 'firebase/firestore';
import { motion } from 'motion/react';
import { ArrowLeft, ChevronRight, ChevronLeft, BookOpen, Eraser, Volume2 } from 'lucide-react';
import confetti from 'canvas-confetti';
import { Letter } from '../types';

export function TracingGame() {
  const { lessonId } = useParams();
  const [letters, setLetters] = useState<Letter[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [appSettings, setAppSettings] = useState<{correctSoundUrl?: string, wrongSoundUrl?: string}>({});
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  
  const lastPosRef = useRef<{x: number, y: number} | null>(null);
  const hueRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, [currentIndex]);

  useEffect(() => {
    if (!lessonId) return;

    const fetchGameData = async () => {
      try {
        // Fetch global settings
        getDocs(collection(db, 'settings')).then(snapshot => {
          if (!snapshot.empty) setAppSettings(snapshot.docs[0].data());
        }).catch(err => console.error("Error loading settings:", err));

        const q = query(collection(db, 'letters'));
        const snapshot = await getDocs(q);
        const data = snapshot.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .filter((l: any) => l.lessonId === lessonId) as Letter[];
        
        // Sort in memory
        data.sort((a, b) => (a.order || 0) - (b.order || 0));
        
        setLetters(data);
        setLoading(false);
      } catch (error) {
        setLoading(false);
        handleFirestoreError(error, OperationType.GET, 'letters');
      }
    };
    fetchGameData();
  }, [lessonId]);

  // Set up canvas style
  useEffect(() => {
    if (!canvasRef.current || !bgCanvasRef.current || letters.length === 0) return;
    
    // Background canvas
    const bgCanvas = bgCanvasRef.current;
    const bgCtx = bgCanvas.getContext('2d');
    if (!bgCtx) return;
    
    // Foreground canvas
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    // Make canvas sharp on high DPI displays
    const rect = canvas.getBoundingClientRect();
    
    bgCanvas.width = rect.width * window.devicePixelRatio;
    bgCanvas.height = rect.height * window.devicePixelRatio;
    bgCtx.scale(window.devicePixelRatio, window.devicePixelRatio);
    
    canvas.width = rect.width * window.devicePixelRatio;
    canvas.height = rect.height * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    
    // Draw background guide letter
    bgCtx.clearRect(0, 0, rect.width, rect.height);
    const fontSize = 320;
    bgCtx.font = `900 ${fontSize}px "Inter", sans-serif`;
    bgCtx.textAlign = 'center';
    bgCtx.textBaseline = 'middle';
    bgCtx.fillStyle = '#e2e8f0'; // slate-200
    bgCtx.fillText(letters[currentIndex].character, rect.width / 2, rect.height / 2);
    
    // Foreground styles
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 40; // thick for tracing
  }, [currentIndex, loading, letters]);

  const speak = (letter: Letter, e?: React.MouseEvent) => {
    e?.stopPropagation();

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    if (letter.audioUrl) {
      // Helper to convert Google Drive view links to direct download links
      let finalUrl = letter.audioUrl;
      const match = letter.audioUrl.match(/drive\.google\.com\/file\/d\/([^/]+)\/view/);
      if (match && match[1]) {
        finalUrl = `https://drive.google.com/uc?export=download&id=${match[1]}`;
      }
      const audio = document.createElement('audio');
      audio.referrerPolicy = 'no-referrer';
      audio.src = finalUrl;
      audioRef.current = audio;
      audio.play().catch(console.error);
      return;
    }
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(letter.character);
      utterance.lang = 'km-KH';
      utterance.rate = 0.8;
      window.speechSynthesis.speak(utterance);
    }
  };

  const getCoordinates = (e: React.MouseEvent | React.TouchEvent | MouseEvent | TouchEvent) => {
    if (!canvasRef.current) return null;
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    
    let clientX, clientY;
    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = (e as React.MouseEvent).clientX;
      clientY = (e as React.MouseEvent).clientY;
    }
    
    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  };

  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    setIsDrawing(true);
    const coords = getCoordinates(e);
    if (!coords || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    
    lastPosRef.current = coords;
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing || !lastPosRef.current) return;
    const coords = getCoordinates(e);
    if (!coords || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    
    hueRef.current = (hueRef.current + 2) % 360;
    
    ctx.beginPath();
    ctx.moveTo(lastPosRef.current.x, lastPosRef.current.y);
    ctx.lineTo(coords.x, coords.y);
    ctx.strokeStyle = `hsl(${hueRef.current}, 80%, 55%)`;
    ctx.stroke();
    
    lastPosRef.current = coords;
  };

  const stopDrawing = () => {
    setIsDrawing(false);
    lastPosRef.current = null;
  };

  const clearCanvas = () => {
    if (!canvasRef.current || letters.length === 0) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    setScore(null);
  };

  const celebrate = () => {
    // Evaluation Logic
    if (!canvasRef.current || !letters[currentIndex]) return;
    
    const canvas = canvasRef.current;
    const userCtx = canvas.getContext('2d');
    if (!userCtx) return;

    // Create a hidden canvas for reference rendering
    const refCanvas = document.createElement('canvas');
    refCanvas.width = canvas.width;
    refCanvas.height = canvas.height;
    const refCtx = refCanvas.getContext('2d');
    if (!refCtx) return;

    // Render the reference letter exactly as displayed in background
    const fontSize = 320;
    refCtx.font = `900 ${fontSize * window.devicePixelRatio}px "Inter", sans-serif`;
    refCtx.textAlign = 'center';
    refCtx.textBaseline = 'middle';
    refCtx.fillStyle = 'black';
    refCtx.fillText(letters[currentIndex].character, refCanvas.width / 2, refCanvas.height / 2);

    // Pixel comparison
    const userData = userCtx.getImageData(0, 0, canvas.width, canvas.height).data;
    const refData = refCtx.getImageData(0, 0, refCanvas.width, refCanvas.height).data;

    let matchCount = 0;
    let totalRefCount = 0;
    let outsideCount = 0;

    for (let i = 3; i < userData.length; i += 4) {
      const userAlpha = userData[i];
      const refAlpha = refData[i];

      if (refAlpha > 0) {
        totalRefCount++;
        if (userAlpha > 0) {
          matchCount++;
        }
      } else if (userAlpha > 0) {
        outsideCount++;
      }
    }

    if (totalRefCount === 0) return; // Should not happen

    // Score calculation
    // Coverage weight - how much of the letter you traced
    const coverage = (matchCount / totalRefCount);
    // Accuracy penalty - how much you drew outside the lines
    const penalty = Math.min(outsideCount / totalRefCount, 0.5);
    
    const finalScore = Math.max(0, Math.round((coverage - penalty) * 100));
    setScore(finalScore);

    if (finalScore > 50) {
      if (appSettings.correctSoundUrl) {
        const audio = new Audio(appSettings.correctSoundUrl);
        audio.play().catch(console.error);
      } else if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance('ត្រឹមត្រូវ');
        utterance.lang = 'km-KH';
        window.speechSynthesis.speak(utterance);
      }
      setTimeout(() => {
        speak(letters[currentIndex]);
      }, 1000);
      
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#f59e0b', '#10b981', '#3b82f6']
      });
    }
  };

  const nextLetter = () => {
    clearCanvas();
    setCurrentIndex((prev) => (prev + 1) % letters.length);
    setScore(null);
  };

  const prevLetter = () => {
    clearCanvas();
    setCurrentIndex((prev) => (prev - 1 + letters.length) % letters.length);
    setScore(null);
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-[50vh]">
        <div className="animate-pulse w-12 h-12 border-4 border-amber-300 border-t-amber-500 rounded-full animate-spin"></div>
      </div>
    );
  }

  if (letters.length === 0) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl text-slate-600 mb-4">No characters found to trace.</h2>
        <Link to={`/lessons/${lessonId}`} className="text-amber-600 hover:underline">Back to Lesson</Link>
      </div>
    );
  }

  const currentLetter = letters[currentIndex];

  return (
    <div className="max-w-2xl mx-auto pb-20">
      {/* Immersive Header - Integrated with global layout */}
      <div className="flex items-center justify-between py-4 mb-2">
        <Link 
          to={`/lessons/${lessonId}`} 
          className="flex items-center gap-2 text-slate-400 hover:text-indigo-600 transition-colors font-bold group"
        >
          <div className="p-2 bg-white rounded-xl shadow-sm border border-slate-100 group-hover:border-indigo-100 group-hover:bg-indigo-50 transition-all">
            <ArrowLeft className="w-5 h-5" />
          </div>
          <span className="text-sm font-playful">ត្រឡប់ក្រោយ</span>
        </Link>
        <div className="flex flex-col items-end">
          <div className="text-[10px] uppercase tracking-widest text-slate-400 font-black mb-1">មេរៀនសរសេរ</div>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
            <span className="font-playful font-black text-slate-700">
               {currentIndex + 1} <span className="text-slate-300">/</span> {letters.length}
            </span>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-[3rem] p-8 sm:p-12 shadow-2xl shadow-indigo-100/50 border border-slate-200/50 relative overflow-hidden">
        <div className="relative aspect-square max-w-[420px] mx-auto w-full bg-slate-50 rounded-[3rem] border-8 border-white shadow-2xl overflow-hidden touch-none" style={{ touchAction: 'none' }}>
           {/* Layered Blurred Background */}
           {currentLetter.imageUrl && (
             <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
               {/* Layer 1: Sharp Image */}
               <img src={currentLetter.imageUrl} alt="" className="absolute inset-0 w-full h-full object-cover opacity-10" />
               
               {/* Layer 2: Blurred Image with Gradient Mask */}
               <img 
                 src={currentLetter.imageUrl} 
                 alt="" 
                 className="absolute inset-0 w-full h-full object-cover blur-[50px] opacity-100" 
                 style={{
                   maskImage: 'linear-gradient(to bottom left, black 0%, transparent 60%)',
                   WebkitMaskImage: 'linear-gradient(to bottom left, black 0%, transparent 60%)'
                 }}
               />
               
               {/* Final Fade to White */}
               <div className="absolute inset-0 bg-gradient-to-tr from-white via-white/40 to-transparent" />
             </div>
           )}

           {/* Subtle Watermark/Pattern */}
           <div className="absolute top-4 left-4 opacity-[0.03] select-none pointer-events-none">
             <BookOpen className="w-12 h-12 text-slate-900" />
           </div>

           {/* Background Guide Canvas */}
           <canvas
             ref={bgCanvasRef}
             className="absolute inset-0 w-full h-full pointer-events-none z-10"
           />

           <button 
             onClick={(e) => speak(currentLetter, e)}
             className="absolute top-4 right-4 z-30 p-4 bg-white/80 backdrop-blur shadow-sm rounded-2xl text-indigo-500 hover:text-indigo-700 hover:bg-indigo-50 transition-all hover:scale-110 active:scale-95"
             title="ស្តាប់សំឡេង (Listen)"
           >
             <Volume2 className="w-6 h-6" />
           </button>

           {/* Canvas for drawing */}
           <canvas
             ref={canvasRef}
             className="absolute inset-0 w-full h-full cursor-crosshair z-20"
             onMouseDown={startDrawing}
             onMouseMove={draw}
             onMouseUp={stopDrawing}
             onMouseOut={stopDrawing}
             onTouchStart={startDrawing}
             onTouchMove={draw}
             onTouchEnd={stopDrawing}
             onTouchCancel={stopDrawing}
           />
        </div>
      </div>

      <div className="mt-10 flex flex-col items-center gap-6">
        <button 
          onClick={celebrate}
          disabled={score !== null}
          className={`w-full max-w-md py-6 font-playful font-black text-3xl rounded-[2.5rem] shadow-2xl transition-all hover:-translate-y-1 active:scale-95 ${
            score !== null 
              ? 'bg-slate-100 text-slate-300 cursor-not-allowed shadow-none border border-slate-200' 
              : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-300 transform-gpu'
          }`}
        >
          {score !== null ? 'ពិនិត្យរួចរាល់' : 'ពិនិត្យ'}
        </button>
        
        <button 
          onClick={clearCanvas}
          className="h-16 px-8 bg-slate-50 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-3xl transition-all flex items-center gap-3 font-black border-2 border-white shadow-lg active:scale-95 group mx-auto"
        >
          <Eraser className="w-6 h-6 group-hover:rotate-12 transition-transform" />
          <span>សម្អាត</span>
        </button>
      </div>

      {/* Result Popup Model */}
      {score !== null && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-6 animate-in fade-in duration-300">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-md" onClick={() => setScore(null)} />
          <motion.div 
            initial={{ scale: 0.9, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            className="bg-white rounded-[3rem] w-full max-w-sm overflow-hidden shadow-2xl relative z-10 p-10 text-center"
          >
            <div className={`w-32 h-32 mx-auto rounded-full flex items-center justify-center mb-6 ${score > 80 ? 'bg-emerald-50 text-emerald-500' : score > 50 ? 'bg-amber-50 text-amber-500' : 'bg-rose-50 text-rose-500'}`}>
              <div className="text-4xl font-black">{score}%</div>
            </div>

            <h3 className="text-2xl font-playful font-black text-slate-900 mb-2">
              {score > 80 ? 'អស្ចារ្យណាស់! ✨' : score > 50 ? 'ល្អណាស់! 👍' : 'ព្យាយាមម្ដងទៀត! 💪'}
            </h3>
            <p className="text-slate-500 font-bold mb-8">
              {score > 80 ? 'Excellent work! You are a master.' : score > 50 ? 'Good job! Keep practicing.' : 'Keep trying, you will get it!'}
            </p>

            <div className="flex flex-col gap-4">
              {score >= 50 ? (
                <>
                  <button 
                    onClick={nextLetter}
                    className="w-full bg-indigo-600 text-white py-5 rounded-2xl font-black text-xl shadow-xl shadow-indigo-100 hover:bg-indigo-700 active:scale-95 transition-all flex items-center justify-center gap-3"
                  >
                    បន្ទាប់ <ChevronRight className="w-6 h-6" />
                  </button>
                  <button 
                    onClick={() => setScore(null)}
                    className="w-full py-4 text-slate-400 font-bold hover:text-slate-600 transition-colors"
                  >
                    លុប / Try Again
                  </button>
                </>
              ) : (
                <button 
                  onClick={clearCanvas}
                  className="w-full bg-rose-500 text-white py-5 rounded-2xl font-black text-xl shadow-xl shadow-rose-100 hover:bg-rose-600 active:scale-95 transition-all flex items-center justify-center gap-3"
                >
                  <Eraser className="w-6 h-6" /> អនុវត្តឡើងវិញ
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
