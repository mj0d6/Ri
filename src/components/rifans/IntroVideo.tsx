import React, { useEffect, useRef, useState } from 'react';

const VIDEO_SRC = '/videos/intro.mp4';
const POSTER_SRC = '/videos/intro-poster.jpg';

const IntroVideo: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    videoEl.muted = true;
    videoEl.defaultMuted = true;
    videoEl.playsInline = true;

    const attemptPlay = () => {
      const playPromise = videoEl.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Ignore autoplay promise rejections before metadata is ready
        });
      }
    };

    if (videoEl.readyState >= 2) {
      attemptPlay();
    } else {
      videoEl.addEventListener('loadeddata', attemptPlay, { once: true });
      return () => videoEl.removeEventListener('loadeddata', attemptPlay);
    }
  }, []);

  return (
    <section
      aria-label="الفيديو الافتتاحي لريفانس المالية"
      className="relative w-full bg-[#090112] overflow-hidden mt-[calc(-1*env(safe-area-inset-top))]"
    >
      {/* Top gradient scrim so the transparent header blends smoothly over the video */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28 sm:h-32 bg-gradient-to-b from-black/70 via-black/30 to-transparent z-10"
      />

      <div className="relative w-full sm:max-w-[460px] md:max-w-[500px] mx-auto">
        {!videoFailed ? (
          <video
            ref={videoRef}
            src={VIDEO_SRC}
            poster={POSTER_SRC}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            disablePictureInPicture
            controlsList="nodownload noplaybackrate noremoteplayback"
            onError={() => setVideoFailed(true)}
            className="block w-full h-auto object-cover select-none"
          />
        ) : (
          <div className="relative aspect-[9/16] w-full overflow-hidden">
            <img
              src={POSTER_SRC}
              alt="ريفانس المالية"
              className="block w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          </div>
        )}
      </div>
    </section>
  );
};

export default IntroVideo;

