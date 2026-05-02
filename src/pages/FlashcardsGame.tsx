import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, where, getDocs, orderBy } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, RefreshCw, Volume2, Image as ImageIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { Letter } from '../types';

export function FlashcardsGame() {
  const { lessonId } = useParams();
  const [letters, setLetters] = useState<Letter[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [loading, setLoading] = useState(true);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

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

  const speak = (text: string, audioUrl?: string, e?: React.MouseEvent) => {
    e?.stopPropagation();

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    if (audioUrl) {
      // Helper to convert Google Drive view links to direct download links
      let finalUrl = audioUrl;
      const match = audioUrl.match(/drive\.google\.com\/file\/d\/([^/]+)\/view/);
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
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'km-KH';
      utterance.rate = 0.8;
      window.speechSynthesis.speak(utterance);
    }
  };

  const nextCard = () => {
    setIsFlipped(false);
    setTimeout(() => {
      setCurrentIndex((prev) => (prev + 1) % letters.length);
    }, 150);
  };

  const prevCard = () => {
    setIsFlipped(false);
    setTimeout(() => {
      setCurrentIndex((prev) => (prev - 1 + letters.length) % letters.length);
    }, 150);
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-[50vh]">
        <div className="animate-pulse w-12 h-12 border-4 border-teal-300 border-t-teal-500 rounded-full animate-spin"></div>
      </div>
    );
  }

  if (letters.length === 0) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl text-slate-600 mb-4">No characters found to play.</h2>
        <Link to={`/lessons/${lessonId}`} className="text-amber-600 hover:underline">Back to Lesson</Link>
      </div>
    );
  }

  const currentLetter = letters[currentIndex];

  return (
    <div className="space-y-6 md:space-y-10 pb-12 md:pb-20 px-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-4 md:py-8">
        <div className="flex items-center gap-5">
          <Link 
            to={`/lessons/${lessonId}`} 
            className="p-3.5 bg-white hover:bg-slate-50 rounded-2xl transition-all text-slate-500 shadow-sm border border-slate-100 active:scale-95"
          >
            <ArrowLeft className="w-6 h-6" />
          </Link>
          <h1 className="text-3xl font-playful font-bold text-slate-900 tracking-tight">កាតរូបភាព</h1>
        </div>
        <div className="bg-white px-5 py-2.5 rounded-2xl font-playful font-bold text-lg shadow-sm border border-slate-100 text-slate-600">
          {currentIndex + 1} <span className="text-slate-300 mx-1">/</span> {letters.length}
        </div>
      </div>

      <div className="max-w-md mx-auto relative perspective-1000">
        <motion.div
          className="relative w-full aspect-square cursor-pointer"
          onClick={() => setIsFlipped(!isFlipped)}
          animate={{ rotateY: isFlipped ? 180 : 0 }}
          transition={{ duration: 0.6, type: 'spring', stiffness: 260, damping: 20 }}
          style={{ transformStyle: 'preserve-3d' }}
        >
          {/* Front (Image / Word) */}
          <div 
            className="absolute inset-0 w-full h-full bg-white border border-slate-100 rounded-[2.5rem] md:rounded-[3.5rem] shadow-2xl shadow-indigo-100/30 flex flex-col items-center justify-center p-6 md:p-12 hover:border-indigo-100 transition-colors"
            style={{ backfaceVisibility: 'hidden' }}
          >
            <div className="flex-1 w-full flex items-center justify-center p-4 relative overflow-hidden group">
              {currentLetter.imageUrl ? (
                <>
                  {/* Layer 1: Sharp Image */}
                  <img src={currentLetter.imageUrl} alt={currentLetter.word} className="w-full h-full object-contain rounded-3xl relative z-10" />
                  
                  {/* Layer 2: Blurred Background */}
                  <div className="absolute inset-0 z-0">
                    <img 
                      src={currentLetter.imageUrl} 
                      alt="" 
                      className="absolute inset-0 w-full h-full object-cover blur-[40px] opacity-100" 
                      style={{
                        maskImage: 'linear-gradient(to top, black 0%, transparent 60%)',
                        WebkitMaskImage: 'linear-gradient(to top, black 0%, transparent 60%)'
                      }}
                    />
                    <div 
                      className="absolute inset-0 bg-gradient-to-t from-white via-white/50 to-transparent" 
                      style={{
                        maskImage: 'linear-gradient(to top, black 0%, transparent 60%)',
                        WebkitMaskImage: 'linear-gradient(to top, black 0%, transparent 60%)'
                      }}
                    />
                  </div>
                </>
              ) : (
                <div className="w-32 h-32 bg-slate-50 rounded-3xl flex items-center justify-center text-slate-200">
                  <ImageIcon className="w-16 h-16" />
                </div>
              )}
            </div>
            <div className="mt-8 text-center">
              <div className="text-4xl font-playful font-bold text-slate-900">{currentLetter.word}</div>
              <p className="text-indigo-400 mt-4 font-bold uppercase tracking-widest text-xs">ចុចដើម្បីមើលអក្សរ</p>
            </div>
          </div>

          {/* Back (Character) */}
          <div 
            className="absolute inset-0 w-full h-full bg-indigo-600 border border-indigo-500 rounded-[2.5rem] md:rounded-[3.5rem] shadow-2xl shadow-indigo-200/40 flex flex-col items-center justify-center p-6 md:p-12"
            style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
          >
            <div className="flex-1 flex flex-col justify-center items-center">
              <span className="text-[180px] font-black text-white block leading-none font-sans drop-shadow-2xl">
                {currentLetter.character}
              </span>
              {currentLetter.word && (
                 <span className="text-3xl font-playful font-bold text-indigo-100 mt-8 opacity-80">{currentLetter.word}</span>
              )}
            </div>
            
            <div className="mt-8 p-5 bg-white/10 rounded-3xl text-white backdrop-blur-sm border border-white/20">
               <Volume2 className="w-10 h-10" />
            </div>
          </div>
        </motion.div>

        <div className="flex justify-between items-center mt-12 gap-6">
           <button 
             onClick={(e) => { e.stopPropagation(); prevCard(); }}
             className="p-5 bg-white hover:bg-slate-50 text-slate-500 rounded-2xl transition-all shadow-sm border border-slate-100 active:scale-95"
           >
             <ChevronLeft className="w-8 h-8" />
           </button>
           
           <button 
             onClick={(e) => { e.stopPropagation(); speak(isFlipped ? currentLetter.character : currentLetter.word, isFlipped ? currentLetter.audioUrl : currentLetter.wordAudioUrl, e); }}
             className="flex-1 py-5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xl rounded-2xl transition-all flex items-center justify-center gap-3 shadow-xl shadow-indigo-100 active:scale-95"
           >
             <Volume2 className="w-8 h-8" /> បើកសម្លេង
           </button>

           <button 
             onClick={(e) => { e.stopPropagation(); nextCard(); }}
             className="p-5 bg-white hover:bg-slate-50 text-slate-500 rounded-2xl transition-all shadow-sm border border-slate-100 active:scale-95"
           >
             <ChevronRight className="w-8 h-8" />
           </button>
        </div>
      </div>
    </div>
  );
}
