export interface Subject {
  id: string;
  name: string;
  icon?: string;
  color?: string;
  thumbnailUrl?: string;
  order: number;
  isHidden: boolean;
}

export interface Lesson {
  id: string;
  title: string;
  description: string;
  thumbnailUrl?: string;
  order: number;
  subjectId: string;
  isHidden?: boolean;
}

export interface Letter {
  id: string;
  lessonId: string;
  character: string;
  word: string;
  imageUrl: string;
  audioUrl?: string;
  wordAudioUrl?: string;
  order: number;
}
