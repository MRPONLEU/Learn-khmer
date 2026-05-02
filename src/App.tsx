/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import React from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import { Home } from './pages/Home';
import { Lessons } from './pages/Lessons';
import { Admin } from './pages/Admin';
import { LessonView } from './pages/LessonView';
import { MatchingGame } from './pages/MatchingGame';
import { FlashcardsGame } from './pages/FlashcardsGame';
import { TracingGame } from './pages/TracingGame';

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div>Loading...</div>;
  if (!user || user.role !== 'admin') return <Navigate to="/" />;
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <Layout>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/subjects/:subjectId" element={<Lessons />} />
            <Route path="/lessons/:lessonId" element={<LessonView />} />
            <Route path="/games/matching/:lessonId" element={<MatchingGame />} />
            <Route path="/games/flashcards/:lessonId" element={<FlashcardsGame />} />
            <Route path="/games/tracing/:lessonId" element={<TracingGame />} />
            <Route 
              path="/admin" 
              element={
                <AdminRoute>
                  <Admin />
                </AdminRoute>
              } 
            />
          </Routes>
        </Layout>
      </Router>
    </AuthProvider>
  );
}
