import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Box, CircularProgress, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { useIsMobile } from '../../hooks/useIsMobile';

interface PullToRefreshProps {
  onRefresh: () => Promise<any> | void;
  children: React.ReactNode;
}

const THRESHOLD = 65;
const MAX_PULL = 90;

export const PullToRefresh: React.FC<PullToRefreshProps> = ({ onRefresh, children }) => {
  const isMobile = useIsMobile();
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const startY = useRef(0);
  const isDraggingRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!isMobile || isRefreshing) return;

    // Only allow pull if we are scrolled to the very top of the window / container
    const isAtTop = window.scrollY <= 0 && (!containerRef.current || containerRef.current.scrollTop <= 0);
    if (isAtTop) {
      startY.current = e.touches[0].clientY;
      isDraggingRef.current = true;
      setDragging(true);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDraggingRef.current || isRefreshing) return;

    const currentY = e.touches[0].clientY;
    const diff = currentY - startY.current;

    if (diff > 0) {
      // Apply elastic damping resistance
      const distance = Math.min(diff * 0.45, MAX_PULL);
      setPullDistance(distance);
    } else {
      isDraggingRef.current = false;
      setDragging(false);
      setPullDistance(0);
    }
  };

  const handleTouchEnd = useCallback(async () => {
    if (!isDraggingRef.current || isRefreshing) return;
    isDraggingRef.current = false;
    setDragging(false);

    if (pullDistance >= THRESHOLD) {
      setIsRefreshing(true);
      setPullDistance(50); // Keep spinner visible during loading
      try {
        await Promise.resolve(onRefresh());
      } catch (err) {
        console.error('Error during pull to refresh:', err);
      } finally {
        setIsRefreshing(false);
        setPullDistance(0);
      }
    } else {
      setPullDistance(0);
    }
  }, [pullDistance, isRefreshing, onRefresh]);

  useEffect(() => {
    if (!isDraggingRef.current && !isRefreshing && pullDistance > 0) {
      setPullDistance(0);
    }
  }, [pullDistance, isRefreshing]);

  if (!isMobile) {
    return <>{children}</>;
  }

  const isTriggered = pullDistance >= THRESHOLD;

  return (
    <Box
      ref={containerRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      sx={{
        position: 'relative',
        width: '100%',
        minHeight: '100%',
        overscrollBehaviorY: 'contain',
      }}
    >
      {/* Pull Indicator Area */}
      <Box
        sx={{
          height: `${pullDistance}px`,
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 1,
          transition: dragging ? 'none' : 'height 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
          bgcolor: 'transparent',
        }}
      >
        {isRefreshing ? (
          <>
            <CircularProgress size={20} sx={{ color: '#25D366' }} />
            <Typography variant="caption" sx={{ color: '#25D366', fontWeight: 600 }}>
              Actualizando...
            </Typography>
          </>
        ) : pullDistance > 15 ? (
          <>
            <RefreshIcon
              sx={{
                fontSize: 20,
                color: isTriggered ? '#25D366' : '#888888',
                transform: `rotate(${pullDistance * 4}deg)`,
                transition: 'transform 0.1s linear',
              }}
            />
            <Typography
              variant="caption"
              sx={{
                color: isTriggered ? '#25D366' : '#666666',
                fontWeight: isTriggered ? 600 : 400,
              }}
            >
              {isTriggered ? 'Suelta para actualizar' : 'Desliza para actualizar'}
            </Typography>
          </>
        ) : null}
      </Box>

      {/* Main Content with smooth spring motion */}
      <Box
        sx={{
          transform: isRefreshing ? 'translateY(0)' : `translateY(0)`,
          transition: dragging ? 'none' : 'transform 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        }}
      >
        {children}
      </Box>
    </Box>
  );
};
