import React from 'react';
import {WhiteboardCanvas} from './WhiteboardCanvas';

export const WhiteboardView: React.FC = () => {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Dijital Yazı Tahtası</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Çok sayfalı çizim, geometrik şekiller, kareli/çizgili zemin, ekran perdesi ve ders günlüğüne kayıt desteği.
        </p>
      </div>
      <WhiteboardCanvas />
    </div>
  );
};
