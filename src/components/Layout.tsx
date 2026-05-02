import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LogIn, LogOut, Settings, BookOpen, Volume2, VolumeX } from 'lucide-react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, signIn, signOut } = useAuth();
  const [bgMusicUrl, setBgMusicUrl] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.3);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, 'settings'), (snapshot) => {
      if (!snapshot.empty) {
        const settings = snapshot.docs[0].data();
        setBgMusicUrl(settings.bgMusicUrl || null);
        if (settings.bgMusicVolume !== undefined) {
           setVolume(settings.bgMusicVolume);
        }
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (bgMusicUrl) {
      if (!audioRef.current) {
        audioRef.current = new Audio(bgMusicUrl);
        audioRef.current.loop = true;
      } else if (audioRef.current.src !== bgMusicUrl) {
        audioRef.current.src = bgMusicUrl;
      }
      
      audioRef.current.volume = volume;

      if (!isMuted) {
        const playPromise = audioRef.current.play();
        if (playPromise !== undefined) {
          playPromise.catch(() => {
            // Autoplay was prevented by the browser. 
            // Add a one-time event listener to start audio on the first user interaction.
            const startAudioOnInteract = () => {
              if (audioRef.current && !isMuted) {
                audioRef.current.play().catch(console.error);
              }
              document.removeEventListener('click', startAudioOnInteract);
              document.removeEventListener('touchstart', startAudioOnInteract);
              document.removeEventListener('keydown', startAudioOnInteract);
            };
            
            document.addEventListener('click', startAudioOnInteract);
            document.addEventListener('touchstart', startAudioOnInteract);
            document.addEventListener('keydown', startAudioOnInteract);
          });
        }
      } else {
        audioRef.current.pause();
      }
    } else {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    }
  }, [bgMusicUrl, isMuted, volume]);

  const toggleMute = () => {
    setIsMuted(!isMuted);
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans selection:bg-indigo-100 selection:text-indigo-900">
      <header className="bg-white/70 backdrop-blur-md sticky top-0 z-50 border-b border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-20 items-center">
            <Link to="/" className="flex items-center gap-3 group">
              <div className="bg-indigo-600 p-2.5 rounded-2xl group-hover:rotate-6 transition-transform shadow-lg shadow-indigo-200">
                <BookOpen className="h-6 w-6 text-white" />
              </div>
              <span className="text-2xl font-playful font-bold text-slate-800 tracking-tight">កូនឆ្លាត</span>
            </Link>
            
            <nav className="flex flex-row items-center gap-4">
              {bgMusicUrl && (
                <div className="flex items-center gap-2 bg-slate-100 rounded-full px-2 py-1">
                  <button
                    onClick={toggleMute}
                    className="flex items-center justify-center w-8 h-8 rounded-full text-slate-600 hover:bg-slate-200 hover:text-indigo-600 transition-colors"
                    title={isMuted ? "Play Music" : "Mute Music"}
                  >
                    {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={isMuted ? 0 : volume}
                    onChange={(e) => {
                      const newVolume = parseFloat(e.target.value);
                      setVolume(newVolume);
                      if (newVolume > 0 && isMuted) setIsMuted(false);
                      if (newVolume === 0 && !isMuted) setIsMuted(true);
                    }}
                    className="w-16 sm:w-24 h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 hidden sm:block"
                  />
                </div>
              )}
              {user?.role === 'admin' && (
                <Link 
                  to="/admin" 
                  className="flex items-center gap-1.5 text-sm font-medium text-amber-700 hover:text-amber-900 bg-amber-100 hover:bg-amber-200 px-3 py-1.5 rounded-lg transition-colors"
                >
                  <Settings className="w-4 h-4" />
                  <span className="hidden sm:inline">Admin Panel</span>
                </Link>
              )}
              
              {user ? (
                <div className="flex items-center gap-3">
                  <div className="hidden sm:flex items-center gap-2">
                    {user.photoURL ? (
                      <img src={user.photoURL} alt="Profile" className="w-8 h-8 rounded-full border border-amber-200" />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-amber-200 flex items-center justify-center text-amber-800 font-medium">
                        {user.displayName?.[0] || user.email?.[0]}
                      </div>
                    )}
                    <span className="text-sm font-medium text-slate-700">{user.displayName || 'Learner'}</span>
                  </div>
                  <button 
                    onClick={signOut}
                    className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-red-600 hover:bg-red-50 px-3 py-1.5 rounded-lg transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    <span className="hidden sm:inline">Sign Out</span>
                  </button>
                </div>
              ) : (
                <button 
                  onClick={signIn}
                  className="flex items-center gap-1.5 text-sm font-medium text-white bg-amber-500 hover:bg-amber-600 px-4 py-2 rounded-lg shadow-sm transition-all"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Sign In</span>
                </button>
              )}
            </nav>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 md:py-8">
        {children}
      </main>
    </div>
  );
}
