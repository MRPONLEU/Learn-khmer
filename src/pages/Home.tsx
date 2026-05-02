import { useEffect, useState } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, orderBy, onSnapshot, where } from 'firebase/firestore';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { BookOpen, ArrowRight } from 'lucide-react';
import { Subject } from '../types';

export function Home() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Fetch all subjects and filter in memory to avoid index requirements and assertion failures
    const q = query(collection(db, 'subjects'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs
        .map(doc => ({
          id: doc.id,
          ...doc.data()
        }))
        .filter((s: any) => !s.isHidden) as Subject[];
      
      // Sort in memory instead of Firestore to avoid potential streaming issues
      data.sort((a, b) => (a.order || 0) - (b.order || 0));
      
      setSubjects(data);
      setLoading(false);
    }, (error) => {
      console.error("Home Firestore error:", error);
      setLoading(false);
      handleFirestoreError(error, OperationType.LIST, 'subjects');
    });

    return () => unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-[50vh]">
        <div className="animate-pulse flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-indigo-300 border-t-indigo-500 rounded-full animate-spin"></div>
          <p className="text-indigo-700 font-medium text-lg tracking-wide">កំពុងផ្ទុក... / Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 md:space-y-16 pb-20">
      <div className="text-center space-y-6 py-12 md:py-20 relative overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[400px] bg-indigo-50/50 rounded-full blur-3xl -z-10" />
        
        <motion.h1 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-5xl sm:text-7xl font-playful font-extrabold text-slate-900 tracking-tight"
        >
          តោះរៀនជាមួយ <span className="text-indigo-600">កូនឆ្លាត</span>
        </motion.h1>
        <motion.p 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="text-xl text-slate-500 font-medium max-w-2xl mx-auto px-4"
        >
          ជ្រើសរើសមុខវិជ្ជាសម្រាប់ការសិក្សារបស់អ្នក!
        </motion.p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8 px-4">
        {subjects.length === 0 ? (
          <div className="col-span-full text-center py-20 bg-white rounded-3xl border border-dashed border-slate-200">
            <p className="text-slate-400 text-lg font-medium">មិនទាន់មានមុខវិជ្ជាសម្រាប់រៀននៅឡើយទេ។</p>
          </div>
        ) : (
          subjects.map((subject, idx) => {
            const colors: Record<string, string> = {
              indigo: 'bg-indigo-50 border-indigo-100 text-indigo-600 hover:bg-indigo-100',
              blue: 'bg-blue-50 border-blue-100 text-blue-600 hover:bg-blue-100',
              rose: 'bg-rose-50 border-rose-100 text-rose-600 hover:bg-rose-100',
              emerald: 'bg-emerald-50 border-emerald-100 text-emerald-600 hover:bg-emerald-100',
              amber: 'bg-amber-50 border-amber-100 text-amber-600 hover:bg-amber-100',
              violet: 'bg-violet-50 border-violet-100 text-violet-600 hover:bg-violet-100',
            };

            const colorClass = colors[subject.color || 'indigo'] || colors.indigo;

            return (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: idx * 0.1 }}
                key={subject.id}
                whileHover={{ y: -10 }}
              >
                <Link 
                  to={`/subjects/${subject.id}`}
                  className={`group relative overflow-hidden block rounded-[2.5rem] border-2 transition-all shadow-sm hover:shadow-xl ${colorClass} min-h-[280px] flex flex-col justify-end`}
                >
                  {subject.thumbnailUrl && (
                    <div className="absolute inset-0 z-0 pointer-events-none">
                      {/* Layer 1: Sharp Image */}
                      <img 
                        src={subject.thumbnailUrl} 
                        alt="" 
                        className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" 
                      />
                      {/* Layer 2: Blurred Image with Gradient Mask */}
                      <img 
                        src={subject.thumbnailUrl} 
                        alt="" 
                        className="absolute inset-0 w-full h-full object-cover blur-[32px] transition-transform duration-500 group-hover:scale-105 opacity-100" 
                        style={{
                          maskImage: 'linear-gradient(to top, black 0%, transparent 75%)',
                          WebkitMaskImage: 'linear-gradient(to top, black 0%, transparent 75%)'
                        }}
                      />
                      {/* Layer 3: White Fade */}
                      <div className="absolute inset-0 bg-gradient-to-t from-white via-white/50 to-transparent" />
                    </div>
                  )}
                  <div className="relative z-10 p-8 flex flex-col items-center text-center gap-6 mt-auto">
                    {!subject.thumbnailUrl && (
                      <div className="text-7xl md:text-8xl mb-2 transition-transform group-hover:scale-110 duration-300">
                        {subject.icon || '📚'}
                      </div>
                    )}
                    <div className="space-y-2">
                      <h2 className="text-3xl font-playful font-bold tracking-tight text-slate-800">
                        {subject.name}
                      </h2>
                      <div className="flex items-center justify-center gap-2 font-bold text-sm opacity-60 uppercase tracking-widest">
                        <span>ចូលសិក្សា</span>
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                      </div>
                    </div>
                  </div>
                </Link>
              </motion.div>
            );
          })
        )}
      </div>
    </div>
  );
}

