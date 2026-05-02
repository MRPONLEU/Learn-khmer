import React, { useState, useEffect } from 'react';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, orderBy, onSnapshot, addDoc, doc, updateDoc, deleteDoc, where } from 'firebase/firestore';
import { Plus, Trash2, Edit2, ChevronRight, BookOpen, Type, Mic, Square } from 'lucide-react';
import { Subject, Lesson, Letter } from '../types';

const AudioRecorder = ({ onRecordComplete }: { onRecordComplete: (base64Url: string) => void }) => {
  const [isRecording, setIsRecording] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          onRecordComplete(reader.result as string);
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach(track => track.stop());
      };
      
      recorder.start();
      setMediaRecorder(recorder);
      setIsRecording(true);
    } catch (err) {
      console.error(err);
      alert("Microphone access denied or error occurred. | សូមអនុញ្ញាតសិទ្ធិប្រើប្រាស់ម៉ៃក្រូហ្វូន។");
    }
  };

  const stopRecording = () => {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.stop();
      setIsRecording(false);
    }
  };

  return (
    <button 
       type="button"
       onClick={isRecording ? stopRecording : startRecording}
       className={`ml-2 p-2 rounded-full cursor-pointer flex items-center justify-center transition-colors ${
         isRecording ? 'bg-rose-500 text-white animate-pulse' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
       }`}
       title={isRecording ? "ចុចដើម្បីបញ្ឈប់ (Stop Recording)" : "ចុចដើម្បីថតសំឡេង (Record Audio)"}
    >
       {isRecording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
    </button>
  );
};

export function Admin() {
  const [activeTab, setActiveTab] = useState<'subjects' | 'lessons' | 'letters' | 'settings'>('subjects');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
  const [letters, setLetters] = useState<Letter[]>([]);
  const [appSettings, setAppSettings] = useState<{ id?: string, correctSoundUrl?: string, wrongSoundUrl?: string, bgMusicUrl?: string, bgMusicVolume?: number }>({});
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState<{ id: string, type: 'subject' | 'lesson' | 'letter', event?: React.MouseEvent } | null>(null);
  
  // Subject Form
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectIcon, setNewSubjectIcon] = useState('');
  const [newSubjectColor, setNewSubjectColor] = useState('');
  const [newSubjectThumbnailUrl, setNewSubjectThumbnailUrl] = useState('');
  const [newSubjectOrder, setNewSubjectOrder] = useState('');
  const [newSubjectIsHidden, setNewSubjectIsHidden] = useState(false);
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);

  // Lesson Form
  const [newLessonTitle, setNewLessonTitle] = useState('');
  const [newLessonDesc, setNewLessonDesc] = useState('');
  const [newLessonThumbnailUrl, setNewLessonThumbnailUrl] = useState('');
  const [newLessonOrder, setNewLessonOrder] = useState('');
  const [newLessonSubjectId, setNewLessonSubjectId] = useState('');
  const [newLessonIsHidden, setNewLessonIsHidden] = useState(false);
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  
  // Letter Form
  const [newLetterChar, setNewLetterChar] = useState('');
  const [newLetterWord, setNewLetterWord] = useState('');
  const [newLetterImage, setNewLetterImage] = useState('');
  const [newLetterAudio, setNewLetterAudio] = useState('');
  const [newLetterWordAudio, setNewLetterWordAudio] = useState('');
  const [newLetterOrder, setNewLetterOrder] = useState('');
  const [editingLetterId, setEditingLetterId] = useState<string | null>(null);

  // Settings Form
  const [correctSoundUrl, setCorrectSoundUrl] = useState('');
  const [wrongSoundUrl, setWrongSoundUrl] = useState('');
  const [bgMusicUrl, setBgMusicUrl] = useState('');
  const [bgMusicVolume, setBgMusicVolume] = useState(0.3);

  useEffect(() => {
    setCorrectSoundUrl(appSettings.correctSoundUrl || '');
    setWrongSoundUrl(appSettings.wrongSoundUrl || '');
    setBgMusicUrl(appSettings.bgMusicUrl || '');
    setBgMusicVolume(appSettings.bgMusicVolume !== undefined ? appSettings.bgMusicVolume : 0.3);
  }, [appSettings]);

  const handleAudioUpload = (file: File | undefined, setAudioState: (url: string) => void) => {
    if (!file) return;
    // Strict limit for Firestore Document size limit (1MB max per document, base64 inflates size by 33%)
    if (file.size > 700 * 1024) {
      alert("ទំហំឯកសារសំឡេងធំពេក! សូមបញ្ចូលឯកសារដែលមានទំហំតូចជាង 700KB។ (Audio file is too large! Please upload under 700KB)");
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      setAudioState(event.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleImageUpload = (file: File | undefined, setImageCallback: (url: string) => void) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 800;
        const MAX_HEIGHT = 800;
        let width = img.width;
        let height = img.height;
        
        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        setImageCallback(dataUrl);
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    if (!auth.currentUser) return;
    
    // Using a simpler query to avoid potential assertion failures on index/ordering issues
    const q = query(collection(db, 'subjects')); 
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const subjectData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Subject[];
      // Sort in memory instead of Firestore to be safe
      subjectData.sort((a, b) => (a.order || 0) - (b.order || 0));
      setSubjects(subjectData);
    }, (error) => {
      console.error("Subjects listener error:", error);
      setStatusMessage({ type: 'error', text: `Subjects load error: ${error.message}` });
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!auth.currentUser) return;
    
    let q;
    if (selectedSubject) {
      q = query(
        collection(db, 'lessons'), 
        where('subjectId', '==', selectedSubject.id)
      );
    } else {
      q = query(collection(db, 'lessons'));
    }

    const unsubscribe = onSnapshot(q, (snapshot) => {
      let lessonData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Lesson[];
      
      if (!selectedSubject) {
        const subjectIds = subjects.map(s => s.id);
        lessonData = lessonData.filter(l => !l.subjectId || !subjectIds.includes(l.subjectId));
      }

      // Sort in memory to avoid index requirements
      lessonData.sort((a, b) => (a.order || 0) - (b.order || 0));
      setLessons(lessonData);
    }, (error) => {
      console.error("Lessons listener error:", error);
    });

    return () => unsubscribe();
  }, [selectedSubject?.id, subjects.length]);

  useEffect(() => {
    if (!auth.currentUser || !selectedLesson) {
      setLetters([]);
      return;
    }
    
    const q = query(
      collection(db, 'letters'), 
      where('lessonId', '==', selectedLesson.id)
    );
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const lettersData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Letter[];
      // Sort in memory
      lettersData.sort((a, b) => (a.order || 0) - (b.order || 0));
      setLetters(lettersData);
    }, (error) => {
      console.error("Letters listener error:", error);
    });
    
    return () => unsubscribe();
  }, [selectedLesson?.id]);

  useEffect(() => {
    if (!auth.currentUser) return;
    const unsubscribe = onSnapshot(collection(db, 'settings'), (snapshot) => {
      if (!snapshot.empty) {
        setAppSettings({ id: snapshot.docs[0].id, ...snapshot.docs[0].data() });
      }
    }, (error) => console.error("Settings listener error:", error));
    return () => unsubscribe();
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;
    setStatusMessage(null);
    try {
      const payload = {
        correctSoundUrl: convertGoogleDriveLink(correctSoundUrl),
        wrongSoundUrl: convertGoogleDriveLink(wrongSoundUrl),
        bgMusicUrl: convertGoogleDriveLink(bgMusicUrl),
        bgMusicVolume,
        updatedAt: Date.now()
      };
      if (appSettings.id) {
        await updateDoc(doc(db, 'settings', appSettings.id), payload);
      } else {
        await addDoc(collection(db, 'settings'), payload);
      }
      setStatusMessage({ type: 'success', text: 'Settings saved / រក្សាទុកការកំណត់ជោគជ័យ។' });
    } catch (err: any) {
      console.error(err);
      setStatusMessage({ type: 'error', text: `Error saving settings: ${err.message}` });
    }
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    try {
      if (!auth.currentUser) {
        setStatusMessage({ type: 'error', text: 'You must be logged in.' });
        return;
      }
      const payload = {
        name: newSubjectName,
        icon: newSubjectIcon,
        color: newSubjectColor,
        thumbnailUrl: newSubjectThumbnailUrl,
        order: Number(newSubjectOrder) || subjects.length + 1,
        isHidden: newSubjectIsHidden,
        updatedAt: Date.now()
      };

      if (editingSubjectId) {
        await updateDoc(doc(db, 'subjects', editingSubjectId), payload);
        setEditingSubjectId(null);
        setStatusMessage({ type: 'success', text: 'Subject updated!' });
      } else {
        await addDoc(collection(db, 'subjects'), {
          ...payload,
          createdBy: auth.currentUser.uid,
          createdAt: Date.now(),
        });
        setStatusMessage({ type: 'success', text: 'Subject created!' });
      }
      setNewSubjectName('');
      setNewSubjectIcon('');
      setNewSubjectColor('');
      setNewSubjectThumbnailUrl('');
      setNewSubjectOrder('');
      setNewSubjectIsHidden(false);
    } catch (error: any) {
      console.error("Subject save error:", error);
      try {
        handleFirestoreError(error, OperationType.WRITE, 'subjects');
      } catch (err: any) {
        let msg = err.message;
        try {
          const parsed = JSON.parse(err.message);
          msg = parsed.error || err.message;
        } catch (e) {}
        setStatusMessage({ type: 'error', text: `Error: ${msg}` });
      }
    }
  };

  const handleAddLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    try {
      if (!auth.currentUser) {
        setStatusMessage({ type: 'error', text: 'You must be logged in.' });
        return;
      }
      const targetSubjectId = newLessonSubjectId || selectedSubject?.id;
      if (!targetSubjectId) {
        setStatusMessage({ type: 'error', text: 'Please select a subject first!' });
        return;
      }

      const payload = {
        subjectId: targetSubjectId,
        title: newLessonTitle,
        description: newLessonDesc,
        thumbnailUrl: newLessonThumbnailUrl,
        order: Number(newLessonOrder) || (editingLessonId ? (lessons.find(l => l.id === editingLessonId)?.order || 1) : lessons.length + 1),
        isHidden: newLessonIsHidden,
        updatedAt: Date.now()
      };

      if (editingLessonId) {
        await updateDoc(doc(db, 'lessons', editingLessonId), payload);
        setEditingLessonId(null);
        setStatusMessage({ type: 'success', text: 'Lesson updated / កែសម្រួលមេរៀនជោគជ័យ!' });
      } else {
        await addDoc(collection(db, 'lessons'), {
          ...payload,
          createdBy: auth.currentUser.uid,
          createdAt: Date.now(),
        });
        setStatusMessage({ type: 'success', text: 'Lesson created / បង្កើតមេរៀនថ្មីជោគជ័យ!' });
      }
      setNewLessonTitle('');
      setNewLessonDesc('');
      setNewLessonThumbnailUrl('');
      setNewLessonOrder('');
      setNewLessonSubjectId('');
      setNewLessonIsHidden(false);
    } catch (error: any) {
      try {
        handleFirestoreError(error, OperationType.WRITE, 'lessons');
      } catch (err: any) {
        let msg = err.message;
        try {
          const parsed = JSON.parse(err.message);
          msg = parsed.error || err.message;
        } catch (e) {}
        setStatusMessage({ type: 'error', text: `Error: ${msg}` });
      }
    }
  };

  // Helper to convert Google Drive view links to direct download links for <audio>
  const convertGoogleDriveLink = (url: string) => {
    if (!url) return url;
    try {
      const match = url.match(/drive\.google\.com\/file\/d\/([^/]+)\/view/);
      if (match && match[1]) {
        return `https://drive.google.com/uc?export=download&id=${match[1]}`;
      }
      return url;
    } catch {
      return url;
    }
  };

  const handleAddLetter = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    try {
      if (!auth.currentUser || !selectedLesson) {
        setStatusMessage({ type: 'error', text: 'Select a lesson first.' });
        return;
      }
      
      const payload: any = {
        character: newLetterChar,
        word: newLetterWord,
        imageUrl: newLetterImage,
        order: Number(newLetterOrder) || (editingLetterId ? (letters.find(l => l.id === editingLetterId)?.order || 1) : letters.length + 1),
        updatedAt: Date.now()
      };
      if (newLetterAudio) payload.audioUrl = convertGoogleDriveLink(newLetterAudio);
      if (newLetterWordAudio) payload.wordAudioUrl = convertGoogleDriveLink(newLetterWordAudio);

      if (editingLetterId) {
        await updateDoc(doc(db, 'letters', editingLetterId), payload);
        setEditingLetterId(null);
        setStatusMessage({ type: 'success', text: 'Character updated / កែសម្រួលតួអក្សរជោគជ័យ!' });
      } else {
        payload.lessonId = selectedLesson.id;
        payload.createdBy = auth.currentUser.uid;
        payload.createdAt = Date.now();
        await addDoc(collection(db, 'letters'), payload);
        setStatusMessage({ type: 'success', text: 'Character created / បង្កើតតួអក្សរជោគជ័យ!' });
      }
      setNewLetterChar('');
      setNewLetterWord('');
      setNewLetterImage('');
      setNewLetterAudio('');
      setNewLetterWordAudio('');
      setNewLetterOrder('');
    } catch (error: any) {
      try {
        handleFirestoreError(error, OperationType.WRITE, 'letters');
      } catch (err: any) {
        let msg = err.message;
        try {
          const parsed = JSON.parse(err.message);
          msg = parsed.error || err.message;
        } catch (e) {}
        setStatusMessage({ type: 'error', text: `Error: ${msg}` });
      }
    }
  };

  const handleDeleteSubject = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDeleteConfirmation({ id, type: 'subject', event: e });
  };

  const confirmDeleteSubject = async (id: string) => {
    try {
      setStatusMessage({ type: 'success', text: 'Deleting... / កំពុងលុប...' });
      await deleteDoc(doc(db, 'subjects', id));
      if (selectedSubject?.id === id) setSelectedSubject(null);
      setStatusMessage({ type: 'success', text: 'Deleted successfully! / លុបមុខវិជ្ជាជោគជ័យ!' });
    } catch (error) {
      handleDeleteError(error, 'subjects');
    } finally {
      setDeleteConfirmation(null);
    }
  };

  const handleDeleteLesson = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDeleteConfirmation({ id, type: 'lesson', event: e });
  };

  const confirmDeleteLesson = async (id: string) => {
    try {
      setStatusMessage({ type: 'success', text: 'Deleting... / កំពុងលុប...' });
      await deleteDoc(doc(db, 'lessons', id));
      if (selectedLesson?.id === id) setSelectedLesson(null);
      setStatusMessage({ type: 'success', text: 'Deleted successfully! / លុបមេរៀនជោគជ័យ!' });
    } catch (error: any) {
      handleDeleteError(error, 'lessons');
    } finally {
      setDeleteConfirmation(null);
    }
  };

  const handleDeleteLetter = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setDeleteConfirmation({ id, type: 'letter' });
  };

  const confirmDeleteLetter = async (id: string) => {
    try {
      setStatusMessage({ type: 'success', text: 'Deleting... / កំពុងលុប...' });
      await deleteDoc(doc(db, 'letters', id));
      setStatusMessage({ type: 'success', text: 'Deleted successfully! / លុបអក្សរជោគជ័យ!' });
    } catch (error: any) {
      handleDeleteError(error, 'letters');
    } finally {
      setDeleteConfirmation(null);
    }
  };

  const handleDeleteError = (error: any, path: string) => {
    console.error(`Delete error on ${path}:`, error);
    try {
      handleFirestoreError(error, OperationType.DELETE, path);
    } catch (err: any) {
      let msg = err.message;
      try {
        const parsed = JSON.parse(err.message);
        msg = parsed.error || err.message;
      } catch (e) {}
      setStatusMessage({ type: 'error', text: `Delete failed: ${msg}` });
    }
  };

  const startEditSubject = (subject: Subject, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingSubjectId(subject.id);
    setNewSubjectName(subject.name);
    setNewSubjectIcon(subject.icon || '');
    setNewSubjectColor(subject.color || '');
    setNewSubjectThumbnailUrl(subject.thumbnailUrl || '');
    setNewSubjectOrder(subject.order.toString());
    setNewSubjectIsHidden(subject.isHidden);
  };

  const startEditLesson = (lesson: Lesson, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingLessonId(lesson.id);
    setNewLessonTitle(lesson.title);
    setNewLessonDesc(lesson.description);
    setNewLessonThumbnailUrl(lesson.thumbnailUrl || '');
    setNewLessonOrder(lesson.order.toString());
    setNewLessonSubjectId(lesson.subjectId || '');
    setNewLessonIsHidden(lesson.isHidden || false);
    // Smooth scroll to form
    const formElement = document.getElementById('lesson-form');
    if (formElement) {
      formElement.scrollIntoView({ behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 400, behavior: 'smooth' });
    }
  };

  const startEditLetter = (letter: Letter, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditingLetterId(letter.id);
    setNewLetterChar(letter.character);
    setNewLetterWord(letter.word);
    setNewLetterImage(letter.imageUrl);
    setNewLetterAudio(letter.audioUrl || '');
    setNewLetterWordAudio(letter.wordAudioUrl || '');
    setNewLetterOrder(letter.order.toString());
  };

  return (
    <div className="space-y-8 pb-32">
      {/* Fixed Status Message (Toast) */}
      {statusMessage && (
        <div className="fixed top-6 right-6 z-[100] animate-in slide-in-from-top-4 duration-300">
          <div className={`px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-3 border ${statusMessage.type === 'success' ? 'bg-emerald-600 text-white border-emerald-500' : 'bg-rose-600 text-white border-rose-500'}`}>
            <div className="font-bold">{statusMessage.text}</div>
            <button onClick={() => setStatusMessage(null)} className="w-6 h-6 flex items-center justify-center hover:bg-black/10 rounded-full">×</button>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmation && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[110] flex items-center justify-center p-6 animate-in fade-in duration-200">
          <div className="bg-white rounded-[2.5rem] w-full max-w-sm overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300">
            <div className="p-8 text-center">
              <div className="w-20 h-20 bg-rose-50 text-rose-500 rounded-full flex items-center justify-center mx-auto mb-6 scale-110">
                <Trash2 className="w-10 h-10" />
              </div>
              <h3 className="text-xl font-black text-slate-900 mb-2">Delete Item?</h3>
              <p className="text-slate-500 font-medium mb-8">
                Are you sure you want to delete this {deleteConfirmation.type}? This action cannot be undone.<br/>
                <span className="text-rose-500/60 font-bold mt-2 block">តើអ្នកពិតជាចង់លុបវាពិតមែនទេ?</span>
              </p>
              <div className="flex flex-col gap-3">
                <button 
                  onClick={() => {
                    if (deleteConfirmation.type === 'subject') confirmDeleteSubject(deleteConfirmation.id);
                    if (deleteConfirmation.type === 'lesson') confirmDeleteLesson(deleteConfirmation.id);
                    if (deleteConfirmation.type === 'letter') confirmDeleteLetter(deleteConfirmation.id);
                  }}
                  className="w-full bg-rose-600 text-white py-4 rounded-2xl font-black text-lg shadow-xl shadow-rose-200 hover:bg-rose-700 active:scale-95 transition-all"
                >
                  Confirm Delete / លុបចោល
                </button>
                <button 
                  onClick={() => setDeleteConfirmation(null)}
                  className="w-full py-4 text-slate-400 font-bold hover:text-slate-600 transition-colors"
                >
                  Cancel / បោះបង់
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-2 p-1 bg-slate-100 rounded-2xl w-fit">
          <button 
            onClick={() => { setActiveTab('subjects'); setStatusMessage(null); }}
            className={`px-6 py-2.5 rounded-xl font-bold transition-all ${activeTab === 'subjects' ? 'bg-white text-indigo-600 shadow-sm scale-105' : 'text-slate-500 hover:text-slate-700'}`}
          >
            Subjects / មុខវិជ្ជា
          </button>
          <button 
            onClick={() => { setActiveTab('lessons'); setStatusMessage(null); }}
            className={`px-6 py-2.5 rounded-xl font-bold transition-all ${activeTab === 'lessons' ? 'bg-white text-emerald-600 shadow-sm scale-105' : 'text-slate-500 hover:text-slate-700'}`}
          >
            Lessons / មេរៀន
          </button>
          <button 
            onClick={() => { setActiveTab('letters'); setStatusMessage(null); }}
            className={`px-6 py-2.5 rounded-xl font-bold transition-all ${activeTab === 'letters' ? 'bg-white text-amber-600 shadow-sm scale-105' : 'text-slate-500 hover:text-slate-700'}`}
          >
            Characters / អក្សរ
          </button>
          <button 
            onClick={() => { setActiveTab('settings'); setStatusMessage(null); }}
            className={`px-6 py-2.5 rounded-xl font-bold transition-all ${activeTab === 'settings' ? 'bg-white text-rose-600 shadow-sm scale-105' : 'text-slate-500 hover:text-slate-700'}`}
          >
            Settings / ការកំណត់
          </button>
        </div>
      </div>

      {/* 4. Settings Panel */}
      {activeTab === 'settings' && (
        <section className="bg-white rounded-[3rem] p-8 md:p-12 shadow-xl shadow-slate-100 overflow-hidden ring-1 ring-slate-100 animate-in fade-in slide-in-from-bottom-4 duration-500">
           <form onSubmit={handleSaveSettings} className="max-w-2xl mx-auto space-y-8">
             <div className="flex items-center gap-4 mb-8">
               <div className="p-4 bg-rose-50 text-rose-500 rounded-2xl">
                 <Mic className="w-8 h-8" />
               </div>
               <div>
                 <h2 className="text-2xl font-black text-slate-800 tracking-tight">Game Sounds / សំឡេងល្បែង</h2>
                 <p className="text-slate-500 font-bold">Configure global audio feedback for answers / កំណត់សំឡេងចម្លើយត្រូវនិងខុសសម្រាប់ហ្គេមទាំងអស់។</p>
               </div>
             </div>

             <div className="space-y-6">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2 uppercase tracking-wider">Correct Answer Sound / សំឡេងចម្លើយត្រូវ</label>
                  <div className="flex gap-4">
                     <div className="flex-1">
                        <div className="p-4 bg-slate-50 rounded-2xl border-2 border-slate-100 focus-within:border-emerald-400 focus-within:bg-white transition-all space-y-3">
                           <div className="flex items-center">
                             <input type="file" accept="audio/*" onChange={(e) => handleAudioUpload(e.target.files?.[0], setCorrectSoundUrl)} className="text-sm font-bold text-slate-500 file:mr-4 file:py-2.5 file:px-5 file:rounded-xl file:border-0 file:text-sm file:font-bold file:bg-emerald-500 file:text-white hover:file:bg-emerald-600 file:cursor-pointer file:transition-colors w-full" />
                             <AudioRecorder onRecordComplete={setCorrectSoundUrl} />
                           </div>
                           <div className="text-xs text-slate-400 font-bold uppercase tracking-wider text-center">— OR / ឬបញ្ជូលលីង —</div>
                           <input
                             type="text"
                             placeholder="https://drive.google.com/..."
                             className="w-full px-4 py-3 bg-white border-2 border-slate-100 rounded-xl outline-none focus:border-emerald-400 transition-colors"
                             value={correctSoundUrl?.startsWith('http') ? correctSoundUrl : ''}
                             onChange={e => setCorrectSoundUrl(e.target.value)}
                           />
                        </div>
                     </div>
                  </div>
                  {correctSoundUrl && (
                    <div className="mt-2 text-emerald-600 font-bold text-sm bg-emerald-50 px-4 py-2 rounded-lg flex justify-between items-center">
                      <span className="truncate">✓ Sound loaded ({correctSoundUrl.startsWith('data:') ? 'file/mic' : 'URL'})</span>
                      <button type="button" onClick={() => setCorrectSoundUrl('')} className="text-rose-500 hover:text-rose-700 underline text-xs">Remove</button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2 uppercase tracking-wider">Wrong Answer Sound / សំឡេងចម្លើយខុស</label>
                  <div className="flex gap-4">
                     <div className="flex-1">
                        <div className="p-4 bg-slate-50 rounded-2xl border-2 border-slate-100 focus-within:border-rose-400 focus-within:bg-white transition-all space-y-3">
                           <div className="flex items-center">
                             <input type="file" accept="audio/*" onChange={(e) => handleAudioUpload(e.target.files?.[0], setWrongSoundUrl)} className="text-sm font-bold text-slate-500 file:mr-4 file:py-2.5 file:px-5 file:rounded-xl file:border-0 file:text-sm file:font-bold file:bg-rose-500 file:text-white hover:file:bg-rose-600 file:cursor-pointer file:transition-colors w-full" />
                             <AudioRecorder onRecordComplete={setWrongSoundUrl} />
                           </div>
                           <div className="text-xs text-slate-400 font-bold uppercase tracking-wider text-center">— OR / ឬបញ្ជូលលីង —</div>
                           <input
                             type="text"
                             placeholder="https://drive.google.com/..."
                             className="w-full px-4 py-3 bg-white border-2 border-slate-100 rounded-xl outline-none focus:border-rose-400 transition-colors"
                             value={wrongSoundUrl?.startsWith('http') ? wrongSoundUrl : ''}
                             onChange={e => setWrongSoundUrl(e.target.value)}
                           />
                        </div>
                     </div>
                  </div>
                  {wrongSoundUrl && (
                    <div className="mt-2 text-rose-600 font-bold text-sm bg-rose-50 px-4 py-2 rounded-lg flex justify-between items-center">
                      <span className="truncate">✓ Sound loaded ({wrongSoundUrl.startsWith('data:') ? 'file/mic' : 'URL'})</span>
                      <button type="button" onClick={() => setWrongSoundUrl('')} className="text-rose-500 hover:text-rose-700 underline text-xs">Remove</button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2 uppercase tracking-wider">Background Music / តន្ត្រីផ្ទៃខាងក្រោយ</label>
                  <div className="flex gap-4">
                     <div className="flex-1">
                        <div className="p-4 bg-slate-50 rounded-2xl border-2 border-slate-100 focus-within:border-indigo-400 focus-within:bg-white transition-all space-y-3">
                           <div className="flex items-center">
                             <input type="file" accept="audio/*" onChange={(e) => handleAudioUpload(e.target.files?.[0], setBgMusicUrl)} className="text-sm font-bold text-slate-500 file:mr-4 file:py-2.5 file:px-5 file:rounded-xl file:border-0 file:text-sm file:font-bold file:bg-indigo-500 file:text-white hover:file:bg-indigo-600 file:cursor-pointer file:transition-colors w-full" />
                             <AudioRecorder onRecordComplete={setBgMusicUrl} />
                           </div>
                           <div className="text-xs text-slate-400 font-bold uppercase tracking-wider text-center">— OR / ឬបញ្ជូលលីង —</div>
                           <input
                             type="text"
                             placeholder="https://drive.google.com/..."
                             className="w-full px-4 py-3 bg-white border-2 border-slate-100 rounded-xl outline-none focus:border-indigo-400 transition-colors"
                             value={bgMusicUrl?.startsWith('http') ? bgMusicUrl : ''}
                             onChange={e => setBgMusicUrl(e.target.value)}
                           />
                        </div>
                     </div>
                  </div>
                  {bgMusicUrl && (
                    <div className="mt-2 space-y-4">
                      <div className="text-indigo-600 font-bold text-sm bg-indigo-50 px-4 py-2 rounded-lg flex justify-between items-center">
                        <span className="truncate">✓ Sound loaded ({bgMusicUrl.startsWith('data:') ? 'file/mic' : 'URL'})</span>
                        <button type="button" onClick={() => setBgMusicUrl('')} className="text-indigo-500 hover:text-indigo-700 underline text-xs">Remove</button>
                      </div>
                      <div>
                        <label className="block text-sm font-bold text-slate-700 mb-2">Default Volume / កម្រិតសំឡេងលំនាំដើម: {Math.round(bgMusicVolume * 100)}%</label>
                        <input
                           type="range"
                           min="0"
                           max="1"
                           step="0.01"
                           value={bgMusicVolume}
                           onChange={(e) => setBgMusicVolume(parseFloat(e.target.value))}
                           className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                        />
                      </div>
                    </div>
                  )}
                </div>
             </div>

             <div className="flex justify-end pt-4 border-t-2 border-slate-100">
               <button 
                 type="submit"
                 className="px-8 py-4 bg-rose-600 text-white font-black rounded-2xl shadow-xl shadow-rose-200 hover:bg-rose-700 active:scale-95 transition-all text-lg"
               >
                 Save Settings / រក្សាទុក
               </button>
             </div>
           </form>
        </section>
      )}

      {/* 1. Subjects Panel */}
      {activeTab === 'subjects' && (
        <section className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 animate-in fade-in zoom-in-95 duration-300">
          <h2 className="text-2xl font-bold flex items-center gap-2 mb-6 text-indigo-900 border-b pb-4">
            <BookOpen className="w-6 h-6" /> Manage Subjects / គ្រប់គ្រងមុខវិជ្ជា
          </h2>
          <div className="grid md:grid-cols-4 gap-8">
            <form onSubmit={handleAddSubject} className="col-span-1 space-y-3">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase ml-1">Name / ឈ្មោះ</label>
                <input required placeholder="Khmer, Math, etc" value={newSubjectName} onChange={e => setNewSubjectName(e.target.value)} className="w-full px-3 py-2 border rounded-lg bg-slate-50 focus:bg-white transition-colors" />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase ml-1">Icon / រូបតំណាង</label>
                <input placeholder="Emoji like 📚 or 📖" value={newSubjectIcon} onChange={e => setNewSubjectIcon(e.target.value)} className="w-full px-3 py-2 border rounded-lg bg-slate-50 focus:bg-white transition-colors" />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase ml-1">Theme Color / ពណ៌</label>
                <input placeholder="indigo, rose, emerald, etc" value={newSubjectColor} onChange={e => setNewSubjectColor(e.target.value)} className="w-full px-3 py-2 border rounded-lg bg-slate-50 focus:bg-white transition-colors" />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase ml-1">Thumbnail / រូបភាព</label>
                <div className="space-y-2">
                  <input type="file" accept="image/*" onChange={(e) => handleImageUpload(e.target.files?.[0], setNewSubjectThumbnailUrl)} className="text-xs file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:text-xs file:bg-indigo-100 file:text-indigo-700 w-full" />
                  <input placeholder="Or image URL..." value={newSubjectThumbnailUrl} onChange={e => setNewSubjectThumbnailUrl(e.target.value)} className="w-full px-3 py-2 border rounded-lg bg-slate-50 focus:bg-white transition-colors text-xs" />
                  {newSubjectThumbnailUrl && <img src={newSubjectThumbnailUrl} alt="Preview" className="h-12 object-contain rounded-md border border-slate-200" />}
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase ml-1">Order / លំដាប់</label>
                <input type="number" placeholder="1, 2, 3..." value={newSubjectOrder} onChange={e => setNewSubjectOrder(e.target.value)} className="w-full px-3 py-2 border rounded-lg bg-slate-50 focus:bg-white transition-colors" />
              </div>
              
              <label className="flex items-center gap-2 text-sm font-medium text-slate-600 bg-slate-50 p-2 rounded-lg cursor-pointer">
                <input type="checkbox" checked={newSubjectIsHidden} onChange={e => setNewSubjectIsHidden(e.target.checked)} className="w-4 h-4 rounded text-indigo-600" />
                Hidden from students / លាក់
              </label>

              <button type="submit" className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold shadow-lg shadow-indigo-200 hover:bg-indigo-700 transition-all active:scale-95">
                {editingSubjectId ? 'Update Subject / កែប្រែមុខវិជ្ជា' : 'Add Subject / បង្កើតមុខវិជ្ជាថ្មី'}
              </button>
              {editingSubjectId && <button type="button" onClick={() => setEditingSubjectId(null)} className="w-full text-xs font-bold text-slate-400 hover:text-slate-600">Cancel / បោះបង់</button>}
            </form>
            
            <div className="col-span-3">
              <div className="bg-slate-50 p-4 rounded-2xl mb-4 text-xs font-bold text-indigo-400 uppercase tracking-widest">
                Existing Subjects ({subjects.length})
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {subjects.map(subject => (
                  <div 
                    key={subject.id} 
                    onClick={() => {
                      setSelectedSubject(subject);
                    }}
                    className={`p-4 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between group ${selectedSubject?.id === subject.id ? 'border-indigo-500 bg-indigo-50/50 shadow-md' : 'border-white hover:border-indigo-100 bg-white shadow-sm'}`}
                  >
                    <div>
                      <span className="text-4xl mb-2 block group-hover:scale-110 transition-transform">{subject.icon}</span>
                      <div className="font-bold text-slate-800 leading-tight text-lg">{subject.name}</div>
                      {subject.isHidden && <span className="text-[10px] text-rose-500 font-bold uppercase tracking-wider bg-rose-50 px-1.5 py-0.5 rounded">Hidden</span>}
                      <div className="text-[10px] font-bold text-slate-300 mt-1 uppercase">Order: {subject.order}</div>
                    </div>
                    <div className="flex justify-end gap-2 mt-4 pt-4 border-t border-slate-100/50">
                       <button onClick={(e) => startEditSubject(subject, e)} className="p-2 bg-slate-50 rounded-xl hover:text-indigo-600 hover:bg-indigo-50 transition-all"><Edit2 className="w-4 h-4" /></button>
                       <button onClick={(e) => handleDeleteSubject(subject.id, e)} className="p-2 bg-slate-50 rounded-xl hover:text-rose-600 hover:bg-rose-50 transition-all"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 2. Lessons Panel */}
      {activeTab === 'lessons' && (
        <section className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 animate-in fade-in zoom-in-95 duration-300">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 border-b pb-4">
            <h2 className="text-2xl font-bold flex items-center gap-3 text-emerald-900">
               {selectedSubject ? (
                 <>
                   <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center font-bold text-2xl">{selectedSubject.icon}</div>
                   Lessons for "{selectedSubject.name}"
                 </>
               ) : (
                 <>
                   <div className="w-10 h-10 bg-rose-50 text-rose-600 rounded-xl flex items-center justify-center font-bold">⚠️</div>
                   Orphaned Lessons / មេរៀនមិនទាន់មានមុខវិជ្ជា
                 </>
               )}
            </h2>
            <div className="flex items-center gap-4">
              {!selectedSubject && lessons.length > 0 && subjects.length > 0 && (
                <div className="flex items-center gap-2 bg-rose-50 p-1.5 rounded-xl border border-rose-100">
                  <span className="text-[10px] font-bold text-rose-600 uppercase ml-2">Move All To:</span>
                  <select 
                    onChange={async (e) => {
                      const targetId = e.target.value;
                      if (!targetId) return;
                      const targetSubject = subjects.find(s => s.id === targetId);
                      if (!targetSubject || !confirm(`Move all ${lessons.length} lessons to "${targetSubject.name}"?`)) return;
                      
                      try {
                        setStatusMessage({ type: 'success', text: 'Moving...' });
                        await Promise.all(lessons.map(l => updateDoc(doc(db, 'lessons', l.id), { subjectId: targetId, updatedAt: Date.now() })));
                        setStatusMessage({ type: 'success', text: 'Moved successfully!' });
                      } catch (err) {
                        setStatusMessage({ type: 'error', text: 'Move failed.' });
                      }
                    }}
                    className="bg-white border-none rounded-lg text-xs font-bold px-2 py-1 outline-none"
                  >
                    <option value="">Select Target...</option>
                    {subjects.map(s => (
                      <option key={s.id} value={s.id}>{s.icon} {s.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-400 uppercase">Change View:</span>
                <select 
                  value={selectedSubject?.id || ''} 
                  onChange={(e) => {
                    const s = subjects.find(sub => sub.id === e.target.value);
                    setSelectedSubject(s || null);
                  }}
                  className="bg-slate-50 border-none rounded-xl text-sm font-bold px-4 py-2 outline-none focus:ring-2 focus:ring-emerald-200"
                >
                  <option value="">Orphaned / Legacy</option>
                  {subjects.map(s => (
                    <option key={s.id} value={s.id}>{s.icon} {s.name}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="grid md:grid-cols-4 gap-8">
            <div className="col-span-1" id="lesson-form">
              <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 sticky top-24">
                <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
                  <Plus className="w-4 h-4" /> {editingLessonId ? 'Edit Lesson' : 'New Lesson'}
                </h3>
                <form onSubmit={handleAddLesson} className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase ml-1">Title / ចំណងជើង</label>
                    <input required placeholder="Lesson 1..." value={newLessonTitle} onChange={e => setNewLessonTitle(e.target.value)} className="w-full px-3 py-2 border rounded-xl bg-white" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase ml-1">Description / ការពិពណ៌នា</label>
                    <textarea placeholder="Learn basic letters..." value={newLessonDesc} onChange={e => setNewLessonDesc(e.target.value)} className="w-full px-3 py-2 border rounded-xl bg-white h-24 resize-none" />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase ml-1">Thumbnail / រូបភាព</label>
                    <div className="space-y-2 bg-white p-2 rounded-xl border">
                      <input type="file" accept="image/*" onChange={(e) => handleImageUpload(e.target.files?.[0], setNewLessonThumbnailUrl)} className="text-xs file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:text-xs file:bg-emerald-100 file:text-emerald-700 w-full" />
                      <input placeholder="Or image URL..." value={newLessonThumbnailUrl} onChange={e => setNewLessonThumbnailUrl(e.target.value)} className="w-full px-3 py-2 border rounded-lg bg-slate-50 focus:bg-white transition-colors text-xs" />
                      {newLessonThumbnailUrl && <img src={newLessonThumbnailUrl} alt="Preview" className="h-12 object-contain rounded-md border border-slate-200" />}
                    </div>
                  </div>
                  
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase ml-1">Move to Subject</label>
                    <select 
                      value={newLessonSubjectId || selectedSubject?.id || ''} 
                      onChange={e => setNewLessonSubjectId(e.target.value)}
                      className="w-full px-3 py-2 border rounded-xl bg-white font-medium"
                      required
                    >
                      <option value="">Select Subject...</option>
                      {subjects.map(s => (
                        <option key={s.id} value={s.id}>{s.icon} {s.name}</option>
                      ))}
                    </select>
                  </div>

                  <label className="flex items-center gap-2 text-sm font-medium text-slate-600 bg-white p-2 rounded-lg cursor-pointer border">
                    <input type="checkbox" checked={newLessonIsHidden} onChange={e => setNewLessonIsHidden(e.target.checked)} className="w-4 h-4 rounded text-emerald-600" />
                    Hidden from students / លាក់
                  </label>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase ml-1">Sort Order / លំដាប់</label>
                    <input type="number" placeholder="1, 2, 3..." value={newLessonOrder} onChange={e => setNewLessonOrder(e.target.value)} className="w-full px-3 py-2 border rounded-xl bg-white" />
                  </div>

                  <button type="submit" className="w-full bg-emerald-600 text-white py-3 rounded-xl font-bold shadow-lg shadow-emerald-100 hover:bg-emerald-700 transition-all">
                    {editingLessonId ? 'Update Lesson / កែសម្រួលមេរៀន' : 'Create Lesson / បង្កើតមេរៀនថ្មី'}
                  </button>
                  {editingLessonId && (
                    <button type="button" onClick={() => {
                      setEditingLessonId(null);
                      setNewLessonTitle('');
                      setNewLessonDesc('');
                      setNewLessonThumbnailUrl('');
                      setNewLessonOrder('');
                      setNewLessonSubjectId('');
                      setNewLessonIsHidden(false);
                    }} className="w-full text-xs font-bold text-slate-400 mt-2">Cancel Edit</button>
                  )}
                </form>
              </div>
            </div>

            <div className="col-span-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                 {lessons.length === 0 ? (
                   <div className="col-span-full py-20 text-center text-slate-400 italic bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200">
                     {selectedSubject ? 'This subject has no lessons yet. Start adding one!' : 'All legacy lessons have been moved into subjects.'}
                   </div>
                 ) : (
                   lessons.map(lesson => (
                     <div 
                       key={lesson.id} 
                       onClick={() => {
                         setSelectedLesson(lesson);
                         // Optional: Auto-switch to characters tab to manage them
                       }}
                       className={`group p-5 rounded-3xl border-2 transition-all cursor-pointer flex flex-col justify-between ${selectedLesson?.id === lesson.id ? 'border-emerald-500 bg-emerald-50 shadow-lg -translate-y-1' : 'border-slate-50 hover:border-emerald-200 bg-slate-50/50 hover:bg-white'}`}
                     >
                       <div>
                         <div className="flex items-center justify-between mb-3">
                           <span className="w-8 h-8 bg-emerald-100 text-emerald-700 text-xs font-bold rounded-lg flex items-center justify-center">#{lesson.order}</span>
                           <div className="flex gap-2">
                              <button onClick={(e) => startEditLesson(lesson, e)} className="p-2 bg-white text-slate-400 hover:text-emerald-600 rounded-lg shadow-sm group-hover:scale-105 transition-transform"><Edit2 className="w-4 h-4" /></button>
                              <button onClick={(e) => handleDeleteLesson(lesson.id, e)} className="p-2 bg-white text-slate-400 hover:text-rose-600 rounded-lg shadow-sm group-hover:scale-105 transition-transform"><Trash2 className="w-4 h-4" /></button>
                           </div>
                         </div>
                         <h3 className="font-bold text-slate-900 text-lg group-hover:text-emerald-700 transition-colors leading-tight mb-2">
                           {lesson.title}
                           {lesson.isHidden && <span className="ml-2 text-[10px] text-rose-500 font-bold uppercase tracking-wider bg-rose-50 px-1.5 py-0.5 rounded">Hidden</span>}
                         </h3>
                         <p className="text-xs text-slate-500 line-clamp-3 font-medium bg-white/50 p-2 rounded-xl border border-slate-100">{lesson.description}</p>
                       </div>
                       <div className="mt-4 flex items-center gap-2 text-xs font-bold text-emerald-600/60 uppercase tracking-tighter">
                          <BookOpen className="w-3 h-3" /> Manage Characters / ចុចដើម្បីគ្រប់គ្រងតួអក្សរ
                       </div>
                     </div>
                   ))
                 )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 3. Letters Panel */}
      {activeTab === 'letters' && (
        <section className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 animate-in fade-in zoom-in-95 duration-300 pb-20">
           <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 border-b pb-4">
              <h2 className="text-2xl font-bold flex items-center gap-3 text-amber-900">
                  {selectedLesson ? (
                    <>
                      <div className="w-10 h-10 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center font-bold text-2xl">{selectedLesson.order}</div>
                      Characters for "{selectedLesson.title}"
                    </>
                  ) : (
                    <>
                      <div className="w-10 h-10 bg-slate-50 text-slate-400 rounded-xl flex items-center justify-center font-bold">🎯</div>
                      Please select a lesson to manage characters
                    </>
                  )}
              </h2>
              
              <div className="flex items-center gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Subject:</label>
                    <select 
                      value={selectedSubject?.id || ''} 
                      onChange={(e) => {
                        const s = subjects.find(sub => sub.id === e.target.value);
                        setSelectedSubject(s || null);
                        setSelectedLesson(null);
                      }}
                      className="block w-40 bg-slate-50 border-none rounded-xl text-xs font-bold px-3 py-2"
                    >
                      <option value="">Legacy / All</option>
                      {subjects.map(s => (
                        <option key={s.id} value={s.id}>{s.icon} {s.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Lesson:</label>
                    <select 
                      value={selectedLesson?.id || ''} 
                      onChange={(e) => {
                        const l = lessons.find(less => less.id === e.target.value);
                        setSelectedLesson(l || null);
                      }}
                      className="block w-48 bg-slate-50 border-none rounded-xl text-xs font-bold px-3 py-2"
                    >
                      <option value="">Select a lesson...</option>
                      {lessons.map(l => (
                        <option key={l.id} value={l.id}>{l.order}. {l.title}</option>
                      ))}
                    </select>
                  </div>
              </div>
           </div>

           {selectedLesson ? (
             <>
               <div className="bg-amber-50/50 p-6 rounded-[2.5rem] border border-amber-100 mb-8">
                 <h3 className="text-sm font-bold text-amber-800 mb-4 flex items-center gap-2" id="character-form">
                    <Plus className="w-4 h-4" /> {editingLetterId ? 'Edit Character / កែប្រែតួអក្សរ' : 'Add New Character / បង្កើតតួអក្សរថ្មី' + (selectedLesson ? ' for ' + selectedLesson.title : '')}
                 </h3>
                 <form onSubmit={handleAddLetter} className="grid grid-cols-1 md:grid-cols-4 gap-6">
                    <div className="space-y-4">
                      <div className="space-y-1">
                        <label className="block text-[10px] font-bold text-slate-400 uppercase ml-1">Character / អក្សរ</label>
                        <input required placeholder="ក" value={newLetterChar} onChange={e => setNewLetterChar(e.target.value)} className="w-full px-4 py-3 border-2 border-amber-100 rounded-2xl bg-white focus:border-amber-400 outline-none transition-all text-xl font-bold text-center" />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[10px] font-bold text-slate-400 uppercase ml-1">Example Word / ពាក្យ</label>
                        <input required placeholder="កង្កែប" value={newLetterWord} onChange={e => setNewLetterWord(e.target.value)} className="w-full px-4 py-2.5 border-2 border-amber-100 rounded-2xl bg-white focus:border-amber-400 outline-none transition-all font-bold" />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[10px] font-bold text-slate-400 uppercase ml-1">Sort Order / លំដាប់</label>
                        <input type="number" placeholder="1, 2, 3..." value={newLetterOrder} onChange={e => setNewLetterOrder(e.target.value)} className="w-full px-4 py-2 border-2 border-amber-100 rounded-2xl bg-white" />
                      </div>
                    </div>
                    
                    <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                       <div className="space-y-3 bg-white p-4 rounded-3xl border border-amber-100">
                          <label className="block text-[10px] font-bold text-slate-400 uppercase border-b pb-2">Visual Asset / រូបភាព</label>
                          <div className="aspect-square bg-slate-50 rounded-2xl flex items-center justify-center overflow-hidden mb-2 border-2 border-dashed border-slate-200">
                            {newLetterImage ? (
                               <div className="relative w-full h-full">
                                  <img src={newLetterImage} className="w-full h-full object-cover" />
                                  <button type="button" onClick={() => setNewLetterImage('')} className="absolute top-2 right-2 p-1 bg-rose-500 text-white rounded-full"><Trash2 className="w-3 h-3" /></button>
                               </div>
                            ) : (
                               <Type className="text-slate-200 w-12 h-12" />
                            )}
                          </div>
                          <input type="file" accept="image/*" onChange={(e) => handleImageUpload(e.target.files?.[0], setNewLetterImage)} className="text-xs w-full file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-amber-50 file:text-amber-700 hover:file:bg-amber-100 cursor-pointer" />
                       </div>

                       <div className="space-y-3 bg-white p-4 rounded-3xl border border-amber-100">
                          <label className="block text-[10px] font-bold text-slate-400 uppercase border-b pb-2">Audio Assets / សំឡេង</label>
                          <div className="space-y-4">
                            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                               <div className="flex items-center mb-2">
                                 <p className="text-[10px] font-bold text-slate-400">Letter Sound / សំឡេងអក្សរ</p>
                                 <AudioRecorder onRecordComplete={setNewLetterAudio} />
                               </div>
                               <div className="flex flex-col gap-2">
                                 <input type="file" accept="audio/*" onChange={(e) => handleAudioUpload(e.target.files?.[0], setNewLetterAudio)} className="text-xs w-full" />
                                 <div className="text-[10px] text-slate-400 font-bold text-center">OR / ឬបញ្ចូលលីង</div>
                                 <input type="text" placeholder="https://..." value={newLetterAudio.startsWith('http') ? newLetterAudio : ''} onChange={e => setNewLetterAudio(e.target.value)} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white outline-none focus:border-indigo-400" />
                               </div>
                               {newLetterAudio && <p className="text-[9px] text-emerald-500 mt-1 font-bold truncate">✔️ {newLetterAudio.startsWith('data:') ? 'Loaded from file/mic' : 'URL linked'}</p>}
                            </div>
                            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                               <div className="flex items-center mb-2">
                                 <p className="text-[10px] font-bold text-slate-400">Word Pronunciation / សំឡេងពាក្យ</p>
                                 <AudioRecorder onRecordComplete={setNewLetterWordAudio} />
                               </div>
                               <div className="flex flex-col gap-2">
                                 <input type="file" accept="audio/*" onChange={(e) => handleAudioUpload(e.target.files?.[0], setNewLetterWordAudio)} className="text-xs w-full" />
                                 <div className="text-[10px] text-slate-400 font-bold text-center">OR / ឬបញ្ចូលលីង</div>
                                 <input type="text" placeholder="https://..." value={newLetterWordAudio.startsWith('http') ? newLetterWordAudio : ''} onChange={e => setNewLetterWordAudio(e.target.value)} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white outline-none focus:border-indigo-400" />
                               </div>
                               {newLetterWordAudio && <p className="text-[9px] text-emerald-500 mt-1 font-bold truncate">✔️ {newLetterWordAudio.startsWith('data:') ? 'Loaded from file/mic' : 'URL linked'}</p>}
                            </div>
                          </div>
                       </div>
                    </div>

                    <div className="flex flex-col justify-end gap-3">
                       <button type="submit" className="w-full bg-amber-600 text-white py-4 rounded-2xl font-black text-lg shadow-xl shadow-amber-200 hover:bg-amber-700 hover:scale-[1.02] active:scale-95 transition-all">
                          {editingLetterId ? 'SAVE CHANGES / រក្សាទុកការកែប្រែ' : 'CREATE CHARACTER / បង្កើតតួអក្សរ'}
                       </button>
                       {editingLetterId && (
                         <button type="button" onClick={() => {
                           setEditingLetterId(null);
                           setNewLetterChar('');
                           setNewLetterWord('');
                           setNewLetterImage('');
                           setNewLetterAudio('');
                           setNewLetterWordAudio('');
                         }} className="w-full py-2 text-xs font-bold text-slate-400 bg-white rounded-xl border border-slate-100">Discard Edits</button>
                       )}
                    </div>
                 </form>
               </div>

               <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-6">
                   {letters.map(letter => (
                    <div 
                      key={letter.id} 
                      className="group relative bg-white border border-slate-100 rounded-[2rem] p-4 hover:shadow-2xl transition-all hover:-translate-y-2"
                    >
                       <div className="absolute top-2 right-2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity z-20 flex flex-col gap-2">
                          <button 
                            onClick={(e) => {
                              startEditLetter(letter, e);
                              const formElem = document.getElementById('character-form');
                              if (formElem) formElem.scrollIntoView({ behavior: 'smooth' });
                            }} 
                            title="Edit / កែប្រែ"
                            className="p-3 bg-white shadow-xl rounded-2xl text-amber-600 hover:bg-amber-50 transition-all border-2 border-amber-50 active:scale-95"
                          >
                            <Edit2 className="w-5 h-5" />
                          </button>
                          <button 
                            onClick={(e) => handleDeleteLetter(letter.id, e)} 
                            title="Delete / លុប"
                            className="p-3 bg-white shadow-xl rounded-2xl text-rose-600 hover:bg-rose-50 transition-all border-2 border-rose-50 active:scale-95"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                       </div>
                       
                       <div 
                         onClick={() => {
                           startEditLetter(letter);
                           const formElem = document.getElementById('character-form');
                           if (formElem) formElem.scrollIntoView({ behavior: 'smooth' });
                         }}
                         className="cursor-pointer"
                       >
                         <div className="aspect-square bg-slate-50 rounded-2xl flex items-center justify-center overflow-hidden mb-4 border border-slate-50 group-hover:bg-amber-50 transition-colors">
                            {letter.imageUrl ? (
                              <img src={letter.imageUrl} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                            ) : (
                              <div className="text-slate-200 font-black text-4xl">?</div>
                            )}
                         </div>
                         <div className="text-center space-y-1">
                            <div className="text-4xl font-black text-slate-900 group-hover:text-amber-600 transition-colors">{letter.character}</div>
                            <div className="text-xs font-bold text-slate-400 truncate tracking-wide px-3 py-1 bg-slate-50 rounded-full inline-block border border-slate-100">{letter.word}</div>
                            <div className="flex justify-center gap-1.5 mt-2 pt-2 border-t border-slate-100/50">
                               <span title="Letter Audio" className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${letter.audioUrl ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-50 text-slate-300'}`}>{letter.audioUrl ? '🔊' : '🔇'} អក្សរ</span>
                               <span title="Word Audio" className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${letter.wordAudioUrl ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-50 text-slate-300'}`}>{letter.wordAudioUrl ? '🔊' : '🔇'} ពាក្យ</span>
                            </div>
                         </div>
                       </div>
                    </div>
                  ))}
               </div>
             </>
           ) : (
             <div className="flex flex-col items-center justify-center py-32 bg-slate-50 rounded-[3rem] border-4 border-dashed border-slate-100">
                <div className="w-24 h-24 bg-white rounded-full flex items-center justify-center shadow-lg mb-6 animate-bounce">
                  <Type className="w-10 h-10 text-amber-200" />
                </div>
                <h3 className="text-xl font-bold text-slate-800">No lesson selected</h3>
                <p className="text-slate-400 max-w-sm text-center mt-2 px-6">
                  Please pick a subject and then a lesson from the filters above or browse through the <b>Lessons Tab</b> first.
                </p>
                <button 
                  onClick={() => setActiveTab('lessons')}
                  className="mt-6 px-8 py-3 bg-amber-500 text-white font-bold rounded-2xl shadow-xl shadow-amber-200 hover:bg-amber-600 transition-all active:scale-95"
                >
                  Go to Lessons Tab
                </button>
             </div>
           )}
        </section>
      )}
    </div>
  );
}
