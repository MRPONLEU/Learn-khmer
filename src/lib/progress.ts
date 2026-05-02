export function getLessonProgress(lessonId: string): number {
  try {
    const saved = localStorage.getItem(`khmer_app_stars_${lessonId}`);
    return saved ? parseInt(saved, 10) : 0;
  } catch (e) {
    console.error("Progress read error", e);
    return 0;
  }
}

export function saveLessonProgress(lessonId: string, stars: number) {
  try {
    const currentStars = getLessonProgress(lessonId);
    if (stars > currentStars) {
      localStorage.setItem(`khmer_app_stars_${lessonId}`, stars.toString());
    }
  } catch (e) {
    console.error("Progress save error", e);
  }
}
