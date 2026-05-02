import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, where, orderBy, onSnapshot, doc, getDoc } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, Volume2, Image as ImageIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Letter } from '../types';

export function LessonView() {
  const { lessonId } = useParams();
  const [letters, setLetters] = useState<Letter[]>([]);
  const [lessonTitle, setLessonTitle] = useState('');
  const [subjectIdState, setSubjectIdState] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedLetter, setSelectedLetter] = useState<Letter | null>(null);
  const [isFlipped, setIsFlipped] = useState(false);
  const [lessonIndex, setLessonIndex] = useState(0);
  const [direction, setDirection] = useState(0);

  const themes = [
    { bg: 'from-indigo-50/50', accent: 'bg-indigo-600', text: 'text-indigo-600', shadow: 'shadow-indigo-100', border: 'border-indigo-100', hover: 'hover:border-indigo-200' },
    { bg: 'from-rose-50/50', accent: 'bg-rose-600', text: 'text-rose-600', shadow: 'shadow-rose-100', border: 'border-rose-100', hover: 'hover:border-rose-200' },
    { bg: 'from-teal-50/50', accent: 'bg-teal-600', text: 'text-teal-600', shadow: 'shadow-teal-100', border: 'border-teal-100', hover: 'hover:border-teal-200' },
    { bg: 'from-amber-50/50', accent: 'bg-amber-600', text: 'text-amber-600', shadow: 'shadow-amber-100', border: 'border-amber-100', hover: 'hover:border-amber-200' },
    { bg: 'from-sky-50/50', accent: 'bg-sky-600', text: 'text-sky-600', shadow: 'shadow-sky-100', border: 'border-sky-100', hover: 'hover:border-sky-200' },
    { bg: 'from-lime-50/50', accent: 'bg-lime-600', text: 'text-lime-600', shadow: 'shadow-lime-100', border: 'border-lime-100', hover: 'hover:border-lime-200' },
  ];

  const theme = themes[lessonIndex % themes.length];
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // Reset flip state when selected letter changes
    setIsFlipped(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, [selectedLetter]);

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

  const speak = (text: string, audioUrl?: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    
    // Stop currently playing audio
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
    // Basic TTS fallback
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'km-KH';
      window.speechSynthesis.speak(utterance);
    }
  };

  useEffect(() => {
    if (selectedLetter) {
      if (isFlipped) {
        speak(selectedLetter.word, selectedLetter.wordAudioUrl);
      } else {
        speak(selectedLetter.character, selectedLetter.audioUrl);
      }
    }
  }, [isFlipped, selectedLetter?.id]);

  useEffect(() => {
    if (!lessonId) return;

    // Fetch lesson info to get index/title
    getDoc(doc(db, 'lessons', lessonId)).then(snap => {
      if (snap.exists()) {
        const data = snap.data();
        setLessonTitle(data.title);
        setSubjectIdState(data.subjectId || '');
        // We could fetch all lessons to find real index, but simpler for now:
        // Or just some stable random index based on ID
        const currentId = lessonId || '';
        const charCodeSum = currentId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
        setLessonIndex(charCodeSum);
      }
    }).catch(e => console.error("Error fetching lesson title", e));

    const q = query(
      collection(db, 'letters'), 
      where('lessonId', '==', lessonId)
    );
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const lettersData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Letter[];
      
      // Sort in memory
      lettersData.sort((a, b) => (a.order || 0) - (b.order || 0));
      
      setLetters(lettersData);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'letters');
      setLoading(false);
    });

    return () => unsubscribe();
  }, [lessonId]);

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-[50vh]">
        <div className="animate-pulse w-12 h-12 border-4 border-amber-300 border-t-amber-500 rounded-full animate-spin"></div>
      </div>
    );
  }

  const selectedIndex = letters.findIndex(l => l.id === selectedLetter?.id);

  const handlePrev = (e?: React.MouseEvent | TouchEvent | MouseEvent) => {
    e?.stopPropagation();
    if (selectedIndex > 0) {
      setDirection(-1);
      setSelectedLetter(letters[selectedIndex - 1]);
    }
  };

  const handleNext = (e?: React.MouseEvent | TouchEvent | MouseEvent) => {
    e?.stopPropagation();
    if (selectedIndex >= 0 && selectedIndex < letters.length - 1) {
      setDirection(1);
      setSelectedLetter(letters[selectedIndex + 1]);
    }
  };

  const handleDragEnd = (_: any, info: any) => {
    const threshold = 50;
    if (info.offset.x > threshold) {
      handlePrev();
    } else if (info.offset.x < -threshold) {
      handleNext();
    }
  };

  const variants = {
    enter: (direction: number) => ({
      x: direction > 0 ? '100%' : direction < 0 ? '-100%' : 0,
      opacity: 0,
      scale: 0.9,
    }),
    center: {
      zIndex: 1,
      x: 0,
      opacity: 1,
      scale: 1,
    },
    exit: (direction: number) => ({
      zIndex: 0,
      x: direction < 0 ? '100%' : direction > 0 ? '-100%' : 0,
      opacity: 0,
      scale: 0.9,
    })
  };

  return (
    <div className={`space-y-6 md:space-y-10 pb-12 md:pb-20 min-h-screen transition-colors duration-500 bg-gradient-to-b ${theme.bg} to-white`}>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 py-4 md:py-8 px-2 max-w-7xl mx-auto w-full">
        <div className="flex items-center gap-6">
          <Link 
            to={subjectIdState ? `/subjects/${subjectIdState}` : '/'} 
            className="p-3.5 bg-white hover:bg-slate-50 rounded-2xl transition-all text-slate-500 shadow-sm border border-slate-100 active:scale-95"
          >
            <ArrowLeft className="w-6 h-6" />
          </Link>
          <h1 className="text-4xl md:text-5xl font-playful font-bold text-slate-900 tracking-tight">{lessonTitle || 'មេរៀន'}</h1>
        </div>
        
        {letters.length > 0 && (
          <div className="flex flex-wrap gap-4">
            <Link
              to={`/games/tracing/${lessonId}`}
              className="px-6 py-4 bg-teal-600 hover:bg-teal-700 text-white font-playful font-bold text-xl rounded-2xl shadow-lg shadow-teal-100 transition-all hover:-translate-y-1 active:translate-y-0"
            >
              សរសេរអក្សរ
            </Link>
            {letters.length > 3 && (
              <Link
                to={`/games/matching/${lessonId}`}
                className="px-6 py-4 bg-orange-600 hover:bg-orange-700 text-white font-playful font-bold text-xl rounded-2xl shadow-lg shadow-orange-100 transition-all hover:-translate-y-1 active:translate-y-0"
              >
                ល្បែងផ្គូផ្គង
              </Link>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 md:gap-4 px-2">
        {letters.length === 0 ? (
          <div className="col-span-full text-center py-20 bg-white rounded-2xl border border-slate-100 shadow-sm text-slate-400 font-medium">
            មិនទាន់មានអក្សរនៅក្នុងមេរៀននេះនៅឡើយទេ។
          </div>
        ) : (
          letters.map((letter, idx) => (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              key={letter.id}
            >
              <button
                onClick={() => {
                  setDirection(0);
                  setSelectedLetter(letter);
                }}
                className={`w-full aspect-square bg-white border border-slate-100 rounded-2xl md:rounded-3xl shadow-sm ${theme.hover} hover:shadow-2xl transition-all flex flex-col items-center justify-center relative overflow-hidden group active:scale-95`}
              >
                <div className="absolute inset-0 bg-gradient-to-br from-slate-50 to-white -z-10" />
                {letter.imageUrl && (
                    <div className="absolute inset-0 z-0 pointer-events-none">
                      {/* Layer 1: Sharp Image */}
                      <img src={letter.imageUrl} alt="" className="absolute inset-0 w-full h-full object-cover group-hover:scale-110 transition-all duration-500" />
                      {/* Layer 2: Blurred Image with Gradient Mask */}
                      <img 
                        src={letter.imageUrl} 
                        alt="" 
                        className="absolute inset-0 w-full h-full object-cover blur-[32px] group-hover:scale-110 transition-all duration-500 opacity-100" 
                        style={{
                          maskImage: 'linear-gradient(to top, black 0%, transparent 70%)',
                          WebkitMaskImage: 'linear-gradient(to top, black 0%, transparent 70%)'
                        }}
                      />
                      {/* Final White Fade */}
                      <div className="absolute inset-0 bg-gradient-to-t from-white via-white/50 to-transparent" />
                    </div>
                )}
                <div className={`relative z-10 text-[90px] md:text-[110px] leading-none font-sans font-black text-slate-800 transition-all group-hover:scale-110 mt-auto mb-4 group-hover:${theme.text} drop-shadow-md`}>
                  {letter.character}
                </div>
              </button>
            </motion.div>
          ))
        )}
      </div>

      {/* Selected Letter Modal */}
      <AnimatePresence mode="popLayout" initial={false}>
        {selectedLetter && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedLetter(null)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div 
              key={selectedLetter.id}
              custom={direction}
              variants={variants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{
                x: { type: "spring", stiffness: 300, damping: 30 },
                opacity: { duration: 0.2 }
              }}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              onDragEnd={handleDragEnd}
              className="relative bg-white rounded-3xl md:rounded-[2.5rem] shadow-2xl max-w-sm w-full p-6 md:p-8 text-center border border-slate-100 overflow-hidden touch-none"
            >
              {/* Close Button at Top Right */}
              <button 
                onClick={() => setSelectedLetter(null)}
                className="absolute top-4 right-4 z-30 p-2 bg-slate-100/80 hover:bg-slate-200 text-slate-500 rounded-full transition-colors active:scale-95"
              >
                <X className="w-6 h-6" />
              </button>

              <div className="absolute top-0 left-0 right-0 h-40 bg-gradient-to-b from-slate-50 to-transparent -z-10" />

              <div className="relative mb-6">
                <motion.div 
                  className="w-full aspect-square relative cursor-pointer"
                  animate={{ rotateY: isFlipped ? 180 : 0 }}
                  transition={{ duration: 0.6, type: "spring", stiffness: 260, damping: 20 }}
                  style={{ transformStyle: 'preserve-3d' }}
                  onClick={() => setIsFlipped(!isFlipped)}
                >
                  {/* Front Side: Character + Background Image */}
                  <div 
                    className="absolute inset-0 w-full h-full rounded-2xl md:rounded-3xl overflow-hidden bg-white border border-slate-100 shadow-[0_10px_30px_rgba(0,0,0,0.03)] flex flex-col items-center justify-end"
                    style={{ backfaceVisibility: 'hidden' }}
                  >
                    {selectedLetter.imageUrl && (
                      <div className="absolute inset-0 z-0 pointer-events-none">
                        {/* Layer 1: Sharp Image */}
                        <img 
                          src={selectedLetter.imageUrl} 
                          alt="" 
                          className="absolute inset-0 w-full h-full object-cover" 
                        />
                        {/* Layer 2: Blurred Image with Gradient Mask */}
                        <img 
                          src={selectedLetter.imageUrl} 
                          alt="" 
                          className="absolute inset-0 w-full h-full object-cover blur-[48px] opacity-100" 
                          style={{
                            maskImage: 'linear-gradient(to top, black 0%, transparent 75%)',
                            WebkitMaskImage: 'linear-gradient(to top, black 0%, transparent 75%)'
                          }}
                        />
                        {/* Layer 3: White Fade */}
                        <div 
                          className="absolute inset-0 bg-gradient-to-t from-white via-white/70 to-transparent" 
                          style={{
                            maskImage: 'linear-gradient(to top, black 0%, transparent 75%)',
                            WebkitMaskImage: 'linear-gradient(to top, black 0%, transparent 75%)'
                          }}
                        />
                      </div>
                    )}
                    <div className="relative z-10 text-[180px] leading-none font-black text-slate-900 drop-shadow-md font-sans mb-8">
                      {selectedLetter.character}
                    </div>
                  </div>

                  {/* Back Side: Clear Full Image + Word */}
                  <div 
                    className="absolute inset-0 w-full h-full rounded-2xl md:rounded-3xl overflow-hidden bg-white border border-slate-100 shadow-[0_10px_30px_rgba(0,0,0,0.03)] flex flex-col items-center justify-center p-2"
                    style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
                  >
                    {selectedLetter.imageUrl ? (
                      <div className="relative w-full h-full group/image">
                        <img 
                          src={selectedLetter.imageUrl} 
                          alt={selectedLetter.word} 
                          className="w-full h-full object-cover rounded-xl md:rounded-2xl" 
                        />
                        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-black/50 backdrop-blur-md text-white px-6 py-2 rounded-full text-2xl font-bold border border-white/20">
                          {selectedLetter.word}
                        </div>
                      </div>
                    ) : (
                      <div className="text-4xl font-playful font-bold text-slate-400">រូបភាព</div>
                    )}
                  </div>
                </motion.div>


              </div>
              
              <div className="space-y-6">
                <div className="flex items-center justify-center gap-6 pt-2">
                  <button 
                    onClick={handlePrev}
                    disabled={selectedIndex === 0}
                    className={`p-5 ${theme.bg} hover:bg-slate-100 disabled:opacity-20 ${theme.text} rounded-full transition-all active:scale-75 border-2 ${theme.border} shadow-sm`}
                  >
                    <ChevronLeft className="w-8 h-8" />
                  </button>
                  
                  <button
                    onClick={(e) => {
                      if (isFlipped) {
                        speak(selectedLetter.word, selectedLetter.wordAudioUrl, e);
                      } else {
                        speak(selectedLetter.character, selectedLetter.audioUrl, e);
                      }
                    }}
                    className={`w-20 h-20 ${theme.accent} text-white rounded-full flex items-center justify-center shadow-xl ${theme.shadow} active:scale-90 transition-transform group`}
                  >
                    <Volume2 className="w-10 h-10 group-hover:scale-110 transition-transform" />
                  </button>

                  <button 
                    onClick={handleNext}
                    disabled={selectedIndex === letters.length - 1}
                    className={`p-5 ${theme.bg} hover:bg-slate-100 disabled:opacity-20 ${theme.text} rounded-full transition-all active:scale-75 border-2 ${theme.border} shadow-sm`}
                  >
                    <ChevronRight className="w-8 h-8" />
                  </button>
                </div>

                <div className={`text-sm font-bold ${theme.text} opacity-60 uppercase tracking-widest`}>
                  {selectedIndex + 1} / {letters.length}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
