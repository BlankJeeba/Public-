import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Home } from 'lucide-react';
import { PageHead } from '../components/PageHead';
import { GAMES, type GameItem } from '../data/games';

export default function Page2() {
  const [activeGame, setActiveGame] = useState<GameItem | null>(null);
  const [iframeHeight, setIframeHeight] = useState<number>(760);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const resizeObserverRef = useRef<ResizeObserver | null>(null);

  const disconnectObserver = useCallback(() => {
    if (resizeObserverRef.current) {
      resizeObserverRef.current.disconnect();
      resizeObserverRef.current = null;
    }
  }, []);

  const syncIframeHeight = useCallback(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;

    const minViewportHeight =
      typeof window !== 'undefined' ? Math.max(window.innerHeight - 72, 560) : 760;

    try {
      const doc = iframe.contentDocument;
      if (!doc) {
        setIframeHeight(minViewportHeight);
        return;
      }

      const bodyHeight = doc.body ? doc.body.scrollHeight : 0;
      const htmlHeight = doc.documentElement ? doc.documentElement.scrollHeight : 0;
      const contentHeight = Math.max(bodyHeight, htmlHeight);

      setIframeHeight(Math.max(minViewportHeight, contentHeight));
    } catch {
      setIframeHeight(minViewportHeight);
    }
  }, []);

  const handleIframeLoad = useCallback(() => {
    disconnectObserver();
    syncIframeHeight();

    const iframe = iframeRef.current;
    if (!iframe) return;

    try {
      const doc = iframe.contentDocument;
      if (doc && typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(() => {
          syncIframeHeight();
        });
        if (doc.body) observer.observe(doc.body);
        if (doc.documentElement) observer.observe(doc.documentElement);
        resizeObserverRef.current = observer;
      }
    } catch {
      // Fall back to viewport-based height if document observation is unavailable
    }
  }, [disconnectObserver, syncIframeHeight]);

  const isImmersiveGame =
    activeGame?.file === '/games/jeeba-typing.html' ||
    activeGame?.file === '/games/jeeba-ride/index.html';

  useEffect(() => {
    if (!activeGame) {
      disconnectObserver();
      return;
    }

    window.scrollTo({ top: 0, behavior: 'auto' });
    setIframeHeight(Math.max(window.innerHeight - 72, 560));

    if (isImmersiveGame) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      const handleIframeMessage = (event: MessageEvent) => {
        if (
          event.origin === window.location.origin &&
          event.data &&
          typeof event.data === 'object' &&
          (event.data as { type?: string }).type === 'jeeba-back-to-games'
        ) {
          setActiveGame(null);
        }
      };
      window.addEventListener('message', handleIframeMessage);
      return () => {
        document.body.style.overflow = prevOverflow;
        window.removeEventListener('message', handleIframeMessage);
        disconnectObserver();
      };
    }

    const handleWindowResize = () => {
      syncIframeHeight();
    };

    const handleIframeMessage = (event: MessageEvent) => {
      if (
        event.origin === window.location.origin &&
        event.data &&
        typeof event.data === 'object' &&
        (event.data as { type?: string }).type === 'jeeba-back-to-games'
      ) {
        setActiveGame(null);
      }
    };

    window.addEventListener('resize', handleWindowResize);
    window.addEventListener('message', handleIframeMessage);
    return () => {
      window.removeEventListener('resize', handleWindowResize);
      window.removeEventListener('message', handleIframeMessage);
      disconnectObserver();
    };
  }, [activeGame, isImmersiveGame, disconnectObserver, syncIframeHeight]);

  return (
    <>
      <PageHead
        title={activeGame ? `${activeGame.name} | Games | BlankJeeba` : 'Games | BlankJeeba'}
        description="Play and learn with interactive games on BlankJeeba."
        indexable={true}
        canonicalBasePath="/games"
      />

      {activeGame && isImmersiveGame ? (
        <div className="fixed inset-0 z-[70] h-[100dvh] w-[100vw] overflow-hidden bg-[#0A0C14]">
          <iframe
            ref={iframeRef}
            key={activeGame.file}
            src={activeGame.file}
            title={activeGame.name}
            allow="fullscreen"
            className="block h-full w-full border-0 bg-[#0A0C14]"
          />
        </div>
      ) : activeGame ? (
        <div className="flex min-h-[calc(100dvh-1px)] w-full flex-col bg-[#F8FAFC] dark:bg-[#0A0C14]">
          {/* Compact top controls above the embedded game */}
          <div className="border-b border-slate-900/10 bg-[#F8FAFC]/95 px-4 py-3 dark:border-white/[0.08] dark:bg-[#0A0C14]/95 sm:px-6">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Link
                  to="/"
                  aria-label="Home"
                  title="Home"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-900/10 bg-white text-[#475569] transition-colors duration-150 hover:border-[#4F46E5]/50 hover:text-[#0F172A] dark:border-white/[0.08] dark:bg-[#11141F] dark:text-[#9AA0B4] dark:hover:border-[#8B84FF]/50 dark:hover:text-[#F3F4F8]"
                >
                  <Home className="h-4 w-4" aria-hidden="true" />
                </Link>

                <button
                  type="button"
                  onClick={() => setActiveGame(null)}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-slate-900/10 bg-white px-4 py-2 text-sm font-medium text-[#0F172A] transition-colors duration-150 hover:border-[#4F46E5]/60 hover:text-[#4F46E5] dark:border-white/[0.08] dark:bg-[#11141F] dark:text-[#F3F4F8] dark:hover:border-[#8B84FF]/60 dark:hover:text-[#8B84FF]"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="whitespace-nowrap">Back to games</span>
                </button>
              </div>

              <p className="min-w-0 truncate text-sm font-medium text-[#475569] dark:text-[#9AA0B4]">
                {activeGame.name}
              </p>
            </div>
          </div>

          {/* Full-width game iframe sized cleanly to avoid double scrollbars */}
          <div className="w-full flex-1">
            <iframe
              ref={iframeRef}
              key={activeGame.file}
              src={activeGame.file}
              title={activeGame.name}
              onLoad={handleIframeLoad}
              style={{ height: `${iframeHeight}px` }}
              className="block w-full border-0 bg-[#0A0C14]"
            />
          </div>
        </div>
      ) : (
        <div className="min-h-[75vh] w-full">
          <div className="mx-auto w-full max-w-4xl px-4 pb-16 pt-4 sm:px-6 sm:pt-6">
            {/* Preserved small Home button */}
            <div className="mb-8">
              <Link
                to="/"
                aria-label="Home"
                title="Home"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-900/10 bg-white text-[#475569] transition-colors duration-150 hover:border-[#4F46E5]/50 hover:text-[#0F172A] dark:border-white/[0.08] dark:bg-[#11141F] dark:text-[#9AA0B4] dark:hover:border-white/20 dark:hover:text-[#F3F4F8]"
              >
                <Home className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            {/* Heading + Subtitle */}
            <header className="mb-8">
              <h1 className="text-3xl font-semibold tracking-tight text-[#0F172A] dark:text-[#F3F4F8] sm:text-4xl">
                Games
              </h1>
              <p className="mt-2 text-base text-[#475569] dark:text-[#9AA0B4]">
                Play and learn
              </p>
            </header>

            {/* Clean game-name-only card grid (1 column mobile, 2 columns tablet+) */}
            <section aria-label="Available games">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {GAMES.map((game) => (
                  <button
                    key={game.file}
                    type="button"
                    onClick={() => setActiveGame(game)}
                    className="group flex min-h-[76px] w-full cursor-pointer items-center justify-between gap-4 rounded-2xl border border-slate-900/10 bg-white px-6 py-5 text-left transition-colors duration-150 hover:border-[#4F46E5]/60 dark:border-white/[0.08] dark:bg-[#11141F] dark:hover:border-[#8B84FF]/60"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-lg font-semibold text-[#0F172A] transition-colors duration-150 group-hover:text-[#4F46E5] dark:text-[#F3F4F8] dark:group-hover:text-[#8B84FF]">
                        {game.name}
                      </span>
                      {game.description && (
                        <span className="mt-1 block text-sm font-normal text-[#475569] dark:text-[#9AA0B4]">
                          {game.description}
                        </span>
                      )}
                    </span>
                    <ChevronRight
                      className="h-5 w-5 shrink-0 text-[#64748B] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#4F46E5] dark:text-[#9AA0B4] dark:group-hover:text-[#8B84FF]"
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}
    </>
  );
}
