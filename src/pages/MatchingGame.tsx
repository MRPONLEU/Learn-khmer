import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, RefreshCw, CheckCircle2, Volume2 } from 'lucide-react';
import confetti from 'canvas-confetti';
import { saveLessonProgress } from '../lib/progress';
import { Letter } from '../types';

export function MatchingGame() {
  const { lessonId } = useParams();
  const [letters, setLetters] = useState<Letter[]>([]);
  const [currentLetter, setCurrentLetter] = useState<Letter | null>(null);
  const [options, setOptions] = useState<Letter[]>([]);
  const [loading, setLoading] = useState(true);
  const [won, setWon] = useState(false);
  const [lessonTitle, setLessonTitle] = useState('');
  const [score, setScore] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [wrongShake, setWrongShake] = useState<string | null>(null);
  const [correctFlash, setCorrectFlash] = useState<string | null>(null);
  const totalQuestions = 10;
  const questionTimeLimit = 10;
  const [timeLeft, setTimeLeft] = useState(questionTimeLimit);

  const [lessonIndex, setLessonIndex] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [appSettings, setAppSettings] = useState<{correctSoundUrl?: string, wrongSoundUrl?: string}>({});

  const colors = [
    { bg: 'from-indigo-50/50', accent: 'bg-indigo-600', text: 'text-indigo-600', ring: 'ring-indigo-100', shadow: 'shadow-indigo-100', border: 'border-indigo-100' },
    { bg: 'from-blue-50/50', accent: 'bg-blue-600', text: 'text-blue-600', ring: 'ring-blue-100', shadow: 'shadow-blue-100', border: 'border-blue-100' },
    { bg: 'from-rose-50/50', accent: 'bg-rose-600', text: 'text-rose-600', ring: 'ring-rose-100', shadow: 'shadow-rose-100', border: 'border-rose-100' },
    { bg: 'from-teal-50/50', accent: 'bg-teal-600', text: 'text-teal-600', ring: 'ring-teal-100', shadow: 'shadow-teal-100', border: 'border-teal-100' },
    { bg: 'from-amber-50/50', accent: 'bg-amber-600', text: 'text-amber-600', ring: 'ring-amber-100', shadow: 'shadow-amber-100', border: 'border-amber-100' },
    { bg: 'from-lime-50/50', accent: 'bg-lime-600', text: 'text-lime-600', ring: 'ring-lime-100', shadow: 'shadow-lime-100', border: 'border-lime-100' },
  ];

  const theme = colors[lessonIndex % colors.length];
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
  }, [currentLetter]);

  useEffect(() => {
    if (!lessonId) return;

    const fetchGameData = async () => {
      try {
        const docRef = await getDoc(doc(db, 'lessons', lessonId));
        if (docRef.exists()) {
          setLessonTitle(docRef.data().title);
          const currentId = lessonId || '';
          const charCodeSum = currentId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
          setLessonIndex(charCodeSum);
        }

        // Fetch global settings
        getDocs(collection(db, 'settings')).then(snapshot => {
          if (!snapshot.empty) setAppSettings(snapshot.docs[0].data());
        }).catch(err => console.error("Error loading settings:", err));

        const q = query(collection(db, 'letters'), where('lessonId', '==', lessonId));
        const snapshot = await getDocs(q);
        const data = snapshot.docs.map(d => ({ id: d.id, ...d.data() })) as Letter[];
        setLetters(data);
        if (data.length >= 2) {
          startGame(data);
        }
        setLoading(false);
      } catch (error) {
        setLoading(false);
        handleFirestoreError(error, OperationType.GET, 'letters');
      }
    };
    fetchGameData();
  }, [lessonId]);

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

  useEffect(() => {
    if (won && lessonId) {
      const starsCount = mistakes === 0 ? 5 : Math.max(1, 5 - mistakes);
      saveLessonProgress(lessonId, starsCount);
      window.dispatchEvent(new Event('progressUpdate'));
    }
  }, [won, lessonId, mistakes]);

  const startGame = (data: Letter[]) => {
    setScore(0);
    setMistakes(0);
    setWon(false);
    nextQuestion(data, 0);
  };

  const playSound = (type: 'correct' | 'wrong' | 'win') => {
    if (type === 'correct' && appSettings.correctSoundUrl) {
      const audio = new Audio(appSettings.correctSoundUrl);
      audio.play().catch(console.error);
      return;
    }
    if (type === 'wrong' && appSettings.wrongSoundUrl) {
      const audio = new Audio(appSettings.wrongSoundUrl);
      audio.play().catch(console.error);
      return;
    }

    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      const ctx = new AudioContextClass();
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      
      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      
      if (type === 'correct') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(600, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.1);
        gainNode.gain.setValueAtTime(0.1, ctx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
        osc.start();
        osc.stop(ctx.currentTime + 0.1);
        setTimeout(() => {
          if ('speechSynthesis' in window) {
            window.speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance('ត្រឹមត្រូវ');
            utterance.lang = 'km-KH';
            window.speechSynthesis.speak(utterance);
          }
        }, 100);
      } else if (type === 'wrong') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(300, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(150, ctx.currentTime + 0.2);
        gainNode.gain.setValueAtTime(0.1, ctx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
        osc.start();
        osc.stop(ctx.currentTime + 0.2);
      } else if (type === 'win') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(400, ctx.currentTime);
        osc.frequency.setValueAtTime(600, ctx.currentTime + 0.1);
        osc.frequency.setValueAtTime(800, ctx.currentTime + 0.2);
        gainNode.gain.setValueAtTime(0.1, ctx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
        osc.start();
        osc.stop(ctx.currentTime + 0.4);
      }
    } catch (e) {
      console.error('Audio playback failed', e);
    }
  };

  const nextQuestion = (data: Letter[], currentScore: number) => {
    if (currentScore >= totalQuestions) {
      playSound('win');
      confetti({ particleCount: 50, spread: 45, origin: { y: 0.6 } });
      setWon(true);
      return;
    }
    
    setIsTransitioning(true);
    
    setTimeout(() => {
      const target = data[Math.floor(Math.random() * data.length)];
      const distractors = data.filter(l => l.id !== target.id).sort(() => 0.5 - Math.random()).slice(0, 3);
      const newOptions = [target, ...distractors].sort(() => 0.5 - Math.random());
      
      setCurrentLetter(target);
      setOptions(newOptions);
      setScore(s => (s === currentScore ? s : currentScore)); // Sync score
      setTimeLeft(questionTimeLimit);
      setIsTransitioning(false);

      setTimeout(() => {
        speak(target);
      }, 300);
    }, 200);
  };

  useEffect(() => {
    if (won || correctFlash || !currentLetter || loading) return;

    if (timeLeft <= 0) {
      playSound('wrong');
      setMistakes(m => m + 1);
      setCorrectFlash(currentLetter.id); // Show correct answer
      setTimeout(() => {
        setCorrectFlash(null);
        setScore(s => s + 1);
        nextQuestion(letters, score + 1);
      }, 1500); 
      return;
    }

    const timer = setInterval(() => {
      setTimeLeft(prev => prev - 0.1);
    }, 100);

    return () => clearInterval(timer);
  }, [timeLeft, won, correctFlash, currentLetter, loading, letters, score]);

  const handleOptionClick = (option: Letter) => {
    if (!currentLetter || correctFlash) return;

    if (option.id === currentLetter.id) {
      playSound('correct');
      setCorrectFlash(option.id);
      setTimeout(() => {
        setCorrectFlash(null);
        setScore(s => s + 1);
        nextQuestion(letters, score + 1);
      }, 1000);
    } else {
      playSound('wrong');
      setMistakes(m => m + 1);
      setWrongShake(option.id);
      setTimeout(() => setWrongShake(null), 500);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-[50vh]">
        <div className="animate-pulse w-12 h-12 border-4 border-amber-300 border-t-amber-500 rounded-full animate-spin"></div>
      </div>
    );
  }

  if (letters.length < 2) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl text-slate-600 mb-4">Not enough characters to play. We need at least 2.</h2>
        <Link to={`/lessons/${lessonId}`} className="text-amber-600 hover:underline">Back to Lesson</Link>
      </div>
    );
  }

  return (
    <div className={`min-h-screen transition-colors duration-500 bg-gradient-to-b ${theme.bg} to-white overflow-x-hidden pb-12`}>
      {/* Top Fixed Timer Bar */}
      <div className="fixed top-0 left-0 right-0 z-50 h-1 bg-white/20">
        <motion.div 
          initial={{ width: 0 }}
          animate={{ width: `${(Math.max(0, timeLeft) / questionTimeLimit) * 100}%` }}
          className={`h-full transition-colors duration-300 ${timeLeft < 3 ? 'bg-rose-500' : theme.accent}`}
        />
      </div>

      <div className="max-w-2xl mx-auto px-4 pt-6">
        {/* Header - Integrated Progress */}
        <div className="flex items-center justify-between mb-8">
          <Link 
            to={`/lessons/${lessonId}`} 
            className={`flex items-center gap-2 p-2 px-4 bg-white/80 backdrop-blur-sm hover:bg-white rounded-xl transition-all ${theme.text} shadow-sm border border-white active:scale-95`}
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="font-bold text-xs">ចាកចេញ</span>
          </Link>
          <div className="px-3 py-1 rounded-xl font-bold text-[10px] bg-white/80 backdrop-blur-sm shadow-sm border border-white text-slate-600">
            {score + 1} / {totalQuestions}
          </div>
          <div className="flex flex-col items-end">
            <h1 className="text-base font-playful font-bold text-slate-800 leading-none">{lessonTitle}</h1>
            <span className={`text-[9px] font-bold uppercase tracking-wider ${theme.text} opacity-50`}>ល្បែងផ្គូផ្គង</span>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {won ? (
            <motion.div 
              key="won"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-center bg-white p-8 md:p-12 rounded-[3.5rem] border border-slate-100 shadow-2xl relative overflow-hidden"
            >
              <div className={`absolute top-0 left-0 right-0 h-48 bg-gradient-to-b ${theme.bg} to-transparent -z-10`} />

              <div className="flex justify-center gap-2 mb-8 relative z-10">
                {[...Array(5)].map((_, i) => {
                  const starsCount = mistakes === 0 ? 5 : Math.max(1, 5 - mistakes);
                  const isEarned = i < starsCount;
                  return (
                    <div
                      key={i}
                      className={`text-4xl md:text-5xl transition-transform duration-500 scale-100 ${isEarned ? 'drop-shadow-lg' : 'opacity-10 grayscale'}`}
                    >
                      ⭐
                    </div>
                  );
                })}
              </div>
              <h2 className="text-4xl md:text-5xl font-playful font-bold text-slate-900 mb-4">អស្ចារ្យណាស់!</h2>
              <p className="text-slate-500 font-medium text-lg mb-8">អ្នកពូកែស្ដាប់ និងចំណាំខ្លាំងណាស់!</p>
              
              <div className="flex flex-col gap-3 relative z-10 max-w-xs mx-auto">
                <button 
                  onClick={() => startGame(letters)}
                  className={`w-full py-5 ${theme.accent} text-white font-bold text-xl rounded-2xl transition-all shadow-lg active:scale-95`}
                >
                  លេងម្ដងទៀត
                </button>
                <Link 
                  to={`/lessons/${lessonId}`}
                  className="w-full py-5 bg-slate-50 text-slate-600 font-bold text-xl rounded-2xl transition-all border border-slate-100 active:scale-95 text-center"
                >
                  ត្រឡប់ទៅមេរៀន
                </Link>
              </div>
            </motion.div>
          ) : (
            <motion.div 
              key="game-play"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-6"
            >
              {/* Game Area */}
              <div className="relative pt-8">
                <div className="grid grid-cols-2 gap-2 md:gap-4 max-w-2xl mx-auto px-2">
                    {options.map((option, idx) => {
                      const isWrong = wrongShake === option.id;
                      const isCorrect = correctFlash === option.id;

                      // Decide mask direction based on card position in 2x2 grid
                      // idx 0: Top Left -> blur starts from bottom-right (near speaker)
                      // idx 1: Top Right -> blur starts from bottom-left (near speaker)
                      // idx 2: Bottom Left -> blur starts from top-right (near speaker)
                      // idx 3: Bottom Right -> blur starts from top-left (near speaker)
                      let maskGradient = 'linear-gradient(to top, black 0%, transparent 70%)';
                      if (idx === 0) maskGradient = 'linear-gradient(to top left, black 0%, transparent 70%)';
                      if (idx === 1) maskGradient = 'linear-gradient(to top right, black 0%, transparent 70%)';
                      if (idx === 2) maskGradient = 'linear-gradient(to bottom left, black 0%, transparent 70%)';
                      if (idx === 3) maskGradient = 'linear-gradient(to bottom right, black 0%, transparent 70%)';

                      return (
                        <motion.div
                          key={option.id}
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ 
                            opacity: 1, 
                            scale: 1, 
                            x: isWrong ? [-10, 10, -10, 10, 0] : 0,
                          }}
                          transition={{ delay: idx * 0.05 }}
                          onClick={() => handleOptionClick(option)}
                          className={`
                            relative aspect-square cursor-pointer transition-all duration-300
                            bg-white rounded-2xl md:rounded-3xl overflow-hidden flex items-center justify-center shadow-lg group
                            ${isCorrect ? 'ring-8 ring-teal-500/20 border-4 border-teal-500 z-10' : isWrong ? 'ring-8 ring-rose-500/20 border-4 border-rose-500 z-10' : 'hover:shadow-2xl border border-slate-50'}
                          `}
                        >
                          {option.imageUrl && (
                            <div className="absolute inset-0 pointer-events-none">
                              {/* Layer 1: Sharp Image */}
                              <img 
                                src={option.imageUrl} 
                                alt="" 
                                className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${isCorrect || isWrong ? 'opacity-100' : 'opacity-60'}`} 
                              />
                              {/* Layer 2: Blurred Image with Gradient Mask */}
                              <img 
                                src={option.imageUrl} 
                                alt="" 
                                className={`absolute inset-0 w-full h-full object-cover blur-[32px] transition-opacity duration-300 ${isCorrect || isWrong ? 'opacity-100' : 'opacity-60'}`} 
                                style={{
                                  maskImage: maskGradient,
                                  WebkitMaskImage: maskGradient
                                }}
                              />
                              {/* Final White Fade - Also follows the mask mood but keep it simple bottom-up or match */}
                              <div 
                                className="absolute inset-0 bg-gradient-to-t from-white via-white/60 to-transparent" 
                                style={{
                                  maskImage: maskGradient,
                                  WebkitMaskImage: maskGradient
                                }}
                              />
                            </div>
                          )}
                        <span className={`relative text-[120px] md:text-[180px] font-black font-sans leading-none ${isCorrect ? 'text-teal-600' : isWrong ? 'text-rose-600' : 'text-slate-800'} drop-shadow-sm`}>
                          {option.character}
                        </span>
                      </motion.div>
                    );
                  })}
                </div>

                {/* Speaker Button - Smaller and Centered */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none">
                  <AnimatePresence mode="wait">
                    {currentLetter && !isTransitioning && (
                      <motion.div
                        key={currentLetter.id}
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        exit={{ scale: 0 }}
                        className="pointer-events-auto"
                      >
                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => speak(currentLetter)}
                          className={`w-20 h-20 md:w-26 md:h-26 bg-white rounded-2xl md:rounded-3xl flex items-center justify-center ${theme.text} border-4 border-white shadow-2xl active:bg-slate-50`}
                        >
                          <div className={`${theme.bg} w-full h-full m-1 rounded-xl md:rounded-2xl flex items-center justify-center shadow-inner`}>
                            <Volume2 className="w-10 h-10 md:w-14 md:h-14" />
                          </div>
                        </motion.button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              <div className="text-center font-bold text-[10px] text-slate-400 bg-white/20 backdrop-blur-sm py-1.5 px-4 rounded-full border border-white/40 max-w-[180px] mx-auto">
                 សូមស្ដាប់សម្លេង និងជ្រើសរើសអក្សរ!
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
