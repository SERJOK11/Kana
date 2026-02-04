import React, { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import { getStoredUrl } from '../../utils/storage';
import { STORAGE_KEY_AVATAR_VRM, DEFAULT_AVATAR_URL } from '../../constants';
import AvatarCanvas from './AvatarCanvas';
import AvatarScene from './AvatarScene';

export default function AvatarViewer({ className, avatarFile, onVrmUrlChange }) {
  const [vrmUrl, setVrmUrl] = useState(() => getStoredUrl() || DEFAULT_AVATAR_URL);
  const [loadError, setLoadError] = useState(null);
  const [retryKey, setRetryKey] = useState(0);
  const [loadProgress, setLoadProgress] = useState(null);
  const [loadTimeSec, setLoadTimeSec] = useState(null);
  const [fileNameFromFile, setFileNameFromFile] = useState(null);
  const blobUrlRef = useRef(null);

  useEffect(() => {
    onVrmUrlChange?.(vrmUrl);
  }, [vrmUrl, onVrmUrlChange]);

  useEffect(() => {
    if (avatarFile) {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
      const url = URL.createObjectURL(avatarFile);
      blobUrlRef.current = url;
      setFileNameFromFile(avatarFile.name);
      setVrmUrl(url);
      setLoadError(null);
    }
  }, [avatarFile]);

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, []);

  const isLoading = loadProgress !== null && loadTimeSec === null && !loadError;

  const handleLoadProgress = useCallback((p) => {
    setLoadProgress(p);
    if (p?.percent === 0) setLoadTimeSec(null);
  }, []);

  const handleLoaded = useCallback((elapsed) => {
    setLoadTimeSec(elapsed);
    setLoadProgress(null);
    setLoadError(null);
  }, []);

  const handleLoadError = useCallback((err) => {
    setLoadError(err);
    setLoadProgress(null);
  }, []);

  const resetToDefault = useCallback(() => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
    try {
      localStorage.removeItem(STORAGE_KEY_AVATAR_VRM);
    } catch {}
    setFileNameFromFile(null);
    setVrmUrl(DEFAULT_AVATAR_URL);
    setLoadError(null);
  }, []);

  return (
    <div className={`${className} relative flex flex-col`} style={{ minHeight: 200, background: '#18181b' }}>
      <div className="flex items-center gap-1 px-2 pt-2 pb-1 border-b border-zinc-800 shrink-0 z-10 bg-zinc-900/80">
        {isLoading && (
          <div className="flex-1 flex flex-col gap-1 min-w-0">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>
                {vrmUrl.startsWith('blob:')
                  ? `Загрузка из файла${fileNameFromFile ? `: ${fileNameFromFile}` : ''}`
                  : 'Загрузка модели'}
              </span>
              <span>
                {loadProgress?.percent != null ? `${Math.round(loadProgress.percent)}%` : '…'}
                {loadProgress?.total > 0 && (
                  <span className="ml-2 text-zinc-500">
                    ({(loadProgress.loaded / 1024).toFixed(1)} / {(loadProgress.total / 1024).toFixed(1)} KB)
                  </span>
                )}
                {vrmUrl.startsWith('blob:') && (!loadProgress?.total || loadProgress.total === 0) && (
                  <span className="ml-2 text-zinc-500">чтение файла…</span>
                )}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-zinc-700 overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${loadProgress?.percent ?? 0}%` }}
              />
            </div>
          </div>
        )}
        {!isLoading && loadTimeSec != null && (
          <span className="text-xs text-zinc-500">Загружено за {loadTimeSec.toFixed(1)} с</span>
        )}
      </div>

      {loadError && (
        <div className="absolute inset-0 bg-zinc-900/95 z-20 flex flex-col items-center justify-center p-4 gap-3 text-sm">
          <p className="text-zinc-300 text-center">Не удалось загрузить модель: {loadError}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setLoadError(null);
                setRetryKey((k) => k + 1);
              }}
              className="px-4 py-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white"
            >
              Повторить
            </button>
            <button
              type="button"
              onClick={() => {
                resetToDefault();
                setLoadError(null);
              }}
              className="px-4 py-2 rounded bg-zinc-600 hover:bg-zinc-500 text-zinc-200"
            >
              Сбросить URL
            </button>
          </div>
        </div>
      )}

      <AvatarCanvas>
        <Suspense fallback={null}>
          <AvatarScene
            key={`${vrmUrl}-${retryKey}`}
            vrmUrl={vrmUrl}
            onLoadError={handleLoadError}
            onLoaded={handleLoaded}
            onLoadProgress={handleLoadProgress}
          />
        </Suspense>
      </AvatarCanvas>
    </div>
  );
}
