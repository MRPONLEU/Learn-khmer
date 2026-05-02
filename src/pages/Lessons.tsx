import { useEffect, useState } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, orderBy, onSnapshot, where, doc, getDoc } from 'firebase/firestore';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { BookMarked, Lock, Star, ArrowRight, ArrowLeft } from 'lucide-react';
import { getLessonProgress } from '../lib/progress';
import { Subject, Lesson } from '../types';

export function Lessons() {
  const { subjectId } = useParams<{ subjectId: string }>();
  const navigate = useNavigate();
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [subject, setSubject] = useState<Subject | null>(null);
  const [loading, setLoading] = useState(true);
  const [updateTrigger, setUpdateTrigger] = useState(0);

  useEffect(() => {
    const handleProgressUpdate = () => setUpdateTrigger(prev => prev + 1);
    window.addEventListener('progressUpdate', handleProgressUpdate);
    return () => window.removeEventListener('progressUpdate', handleProgressUpdate);
  }, []);

  useEffect(() => {
    if (!subjectId) return;

    // Fetch subject info
    const fetchSubject = async () => {
      try {
        const docRef = doc(db, 'subjects', subjectId);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          setSubject({ id: docSnap.id, ...docSnap.data() } as Subject);
        }
      } catch (err) {
        console.error("Error fetching subject:", err);
      }
    };
    fetchSubject();

    // Fetch lessons for this subject - simplified to avoid index issues and assertion failures
    const q = query(
      collection(db, 'lessons')
    );
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const lessonData = snapshot.docs
        .map(doc => ({
          id: doc.id,
          ...doc.data()
        }))
        .filter((l: any) => l.subjectId === subjectId && !l.isHidden) as Lesson[];
      
      // Sort in memory instead of Firestore to avoid potential streaming issues
      lessonData.sort((a, b) => (a.order || 0) - (b.order || 0));
      
      setLessons(lessonData);
      setLoading(false);
    }, (error) => {
      setLoading(false);
      handleFirestoreError(error, OperationType.LIST, 'lessons');
    });

    return () => unsubscribe();
  }, [subjectId]);

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-[50vh]">
        <div className="animate-pulse flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-indigo-300 border-t-indigo-500 rounded-full animate-spin"></div>
          <p className="text-indigo-700 font-medium text-lg">កំពុងផ្ទុកមេរៀន... / Loading Lessons...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 md:space-y-12 pb-20">
      <div className="flex flex-col items-start gap-4 pt-8">
        <button 
          onClick={() => navigate('/')}
          className="flex items-center gap-2 text-slate-500 hover:text-indigo-600 font-bold transition-colors"
        >
          <ArrowLeft className="w-5 h-5" /> ត្រឡប់ក្រោយ
        </button>
        <div className="flex items-center gap-4">
           <div className="text-5xl md:text-6xl">{subject?.icon}</div>
           <div>
             <h1 className="text-3xl md:text-4xl font-playful font-extrabold text-slate-900 tracking-tight">
               {subject?.name}
             </h1>
             <p className="text-slate-500 font-medium">ជ្រើសរើសមេរៀនដើម្បីចាប់ផ្តើម</p>
           </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 px-2">
        {lessons.length === 0 ? (
          <div className="col-span-full text-center py-20 bg-white rounded-3xl border border-dashed border-slate-200">
            <p className="text-slate-400 text-lg font-medium">មិនទាន់មានមេរៀនសម្រាប់មុខវិជ្ជានេះទេមកដល់ពេលនេះ។</p>
          </div>
        ) : (
          lessons.map((lesson, idx) => {
            const isUnlocked = idx === 0 || getLessonProgress(lessons[idx - 1].id) >= 3;
            const stars = getLessonProgress(lesson.id);

            const themes = [
              { color: 'indigo', text: 'text-indigo-600', bg: 'bg-indigo-50', border: 'border-indigo-100', hover: 'hover:border-indigo-200' },
              { color: 'emerald', text: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-100', hover: 'hover:border-emerald-200' },
              { color: 'rose', text: 'text-rose-600', bg: 'bg-rose-50', border: 'border-rose-100', hover: 'hover:border-rose-200' },
              { color: 'amber', text: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-100', hover: 'hover:border-amber-200' },
              { color: 'violet', text: 'text-violet-600', bg: 'bg-violet-50', border: 'border-violet-100', hover: 'hover:border-violet-200' },
            ];

            const theme = themes[idx % themes.length];

            return (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                whileHover={isUnlocked ? { y: -8, scale: 1.02 } : {}}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: idx * 0.05 }}
                key={lesson.id}
              >
                <Link 
                  to={isUnlocked ? `/lessons/${lesson.id}` : '#'}
                  onClick={(e) => {
                    if (!isUnlocked) {
                      e.preventDefault();
                    }
                  }}
                  className={`block relative overflow-hidden group h-full rounded-[2rem] border-2 transition-all duration-300 min-h-[300px] flex flex-col justify-end ${
                    isUnlocked 
                      ? `bg-white ${theme.border} ${theme.hover} shadow-sm hover:shadow-xl hover:-translate-y-1` 
                      : 'bg-slate-50 border-slate-200 grayscale cursor-not-allowed opacity-80'
                  }`}
                >
                  {lesson.thumbnailUrl && (
                    <div className="absolute inset-0 z-0 pointer-events-none">
                      {/* Layer 1: Sharp Image */}
                      <img 
                        src={lesson.thumbnailUrl} 
                        alt="" 
                        className={`absolute inset-0 w-full h-full object-cover transition-transform duration-500 ${isUnlocked ? 'group-hover:scale-105' : 'grayscale'}`} 
                      />
                      {/* Layer 2: Blurred Image with Gradient Mask */}
                      <img 
                        src={lesson.thumbnailUrl} 
                        alt="" 
                        className={`absolute inset-0 w-full h-full object-cover blur-[32px] transition-transform duration-500 opacity-100 ${isUnlocked ? 'group-hover:scale-105' : 'grayscale'}`} 
                        style={{
                          maskImage: 'linear-gradient(to top, black 0%, transparent 75%)',
                          WebkitMaskImage: 'linear-gradient(to top, black 0%, transparent 75%)'
                        }}
                      />
                      {/* Layer 3: White Fade */}
                      <div className="absolute inset-0 bg-gradient-to-t from-white via-white/50 to-transparent" />
                    </div>
                  )}

                  <div className="relative z-10 p-8 flex flex-col h-full">
                    <div className="flex justify-between items-start mb-6">
                      <div className={`w-14 h-14 rounded-2xl flex items-center justify-center font-playful text-2xl font-bold shadow-sm ${
                        isUnlocked 
                          ? `${theme.bg} ${theme.text}`
                          : 'bg-slate-200 text-slate-400'
                      }`}>
                        {isUnlocked ? idx + 1 : <Lock className="w-6 h-6" />}
                      </div>

                      {isUnlocked && stars > 0 && (
                        <div className="flex gap-1 bg-white/60 backdrop-blur-sm p-2 rounded-xl border border-amber-100">
                          {[...Array(5)].map((_, starIdx) => (
                            <Star 
                              key={starIdx} 
                              className={`w-4 h-4 ${starIdx < stars ? 'fill-amber-400 text-amber-400' : 'fill-slate-200 text-slate-200'}`} 
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-3 mt-auto">
                      <h3 className={`text-2xl font-playful font-bold tracking-tight drop-shadow-sm ${isUnlocked ? 'text-slate-900' : 'text-slate-500'}`}>
                        {lesson.title}
                      </h3>
                      <p className={`font-medium line-clamp-2 leading-relaxed drop-shadow-sm ${isUnlocked ? 'text-slate-700' : 'text-slate-400'}`}>
                        {lesson.description}
                      </p>
                    </div>

                    <div className={`mt-6 flex items-center font-playful font-bold text-lg transition-all ${
                      isUnlocked ? `${theme.text} opacity-0 group-hover:opacity-100` : 'text-slate-400'
                    }`}>
                      {isUnlocked ? (
                        <>
                          ចូលរៀន <ArrowRight className="w-5 h-5 ml-2 transition-transform group-hover:translate-x-1" />
                        </>
                      ) : (
                        <>
                          <Lock className="w-4 h-4 mr-2" />
                          បិទជិត
                        </>
                      )}
                    </div>
                  </div>
                </Link>
              </motion.div>
            )
          })
        )}
      </div>
    </div>
  );
}
