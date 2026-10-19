import { useState } from 'react';
import {
  Box,
  Paper,
  Typography,
  IconButton,
  Menu,
  MenuItem,
  Collapse,
  CircularProgress,
  Alert,
} from '@mui/material';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useIsMobile } from '../../hooks/useIsMobile';
import { PullToRefresh } from './PullToRefresh';

export interface Column<T> {
  /** Property key on the data object */
  key: string;
  /** Column header label */
  label: string;
  /** Optional fixed width (CSS value) */
  width?: string;
  /** Optional custom renderer; falls back to `String(item[key])` */
  render?: (item: T) => React.ReactNode;
}

interface EntityListCardProps<T> {
  columns: Column<T>[];
  data: T[];
  /** Which property to use as the React key for each row */
  keyField: string;
  onEdit?: (item: T) => void;
  onDelete?: (item: T) => void;
  /** Content revealed when a row is expanded */
  renderExpandedContent?: (item: T) => React.ReactNode;
  /** Extra action buttons rendered before the ⋮ menu (e.g. toggle) */
  extraActions?: (item: T) => React.ReactNode;
  loading?: boolean;
  emptyMessage?: string;
  /** Optional pull-to-refresh handler on mobile */
  onRefresh?: () => Promise<any> | void;
}

export function EntityListCard<T extends Record<string, any>>({
  columns,
  data,
  keyField,
  onEdit,
  onDelete,
  renderExpandedContent,
  extraActions,
  loading = false,
  emptyMessage = 'No hay registros.',
  onRefresh,
}: EntityListCardProps<T>) {
  const isMobile = useIsMobile();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null);
  const [menuItem, setMenuItem] = useState<T | null>(null);

  const handleToggleExpand = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  const handleMenuOpen = (event: React.MouseEvent<HTMLElement>, item: T) => {
    setMenuAnchor(event.currentTarget);
    setMenuItem(item);
  };

  const handleMenuClose = () => {
    setMenuAnchor(null);
    setMenuItem(null);
  };

  // ---------- Loading / Empty states ----------
  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (data.length === 0) {
    return (
      <Alert severity="info" sx={{ borderRadius: 2 }}>
        {emptyMessage}
      </Alert>
    );
  }

  // ---------- Mobile Card View ----------
  if (isMobile) {
    const cardList = (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        {data.map((item) => {
          const id = String(item[keyField]);
          const isExpanded = expandedId === id;
          const firstCol = columns[0];
          const remainingCols = columns.slice(1);

          return (
            <Paper
              key={id}
              variant="outlined"
              sx={{
                borderRadius: 2.5,
                overflow: 'hidden',
                borderLeft: '4px solid #5CB85C',
                bgcolor: '#ffffff',
                boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
              }}
            >
              {/* Card Header: Primary title & actions */}
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  p: 1.5,
                  pb: 1,
                  borderBottom: remainingCols.length > 0 ? '1px solid #f1f5f9' : 'none',
                }}
              >
                <Box sx={{ flex: 1, pr: 1 }}>
                  <Typography
                    variant="caption"
                    sx={{ color: '#888', textTransform: 'uppercase', fontSize: '0.68rem', fontWeight: 600 }}
                  >
                    {firstCol.label}
                  </Typography>
                  <Box sx={{ fontWeight: 600, fontSize: '0.98rem', color: '#1e293b' }}>
                    {firstCol.render ? firstCol.render(item) : String(item[firstCol.key] ?? '')}
                  </Box>
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
                  {extraActions && extraActions(item)}
                  {(onEdit || onDelete) && (
                    <IconButton
                      size="small"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleMenuOpen(e, item);
                      }}
                      sx={{ color: '#666' }}
                      aria-label="Opciones"
                    >
                      <MoreVertIcon fontSize="small" />
                    </IconButton>
                  )}
                </Box>
              </Box>

              {/* Card Body: Remaining columns as clean key-value rows */}
              {remainingCols.length > 0 && (
                <Box sx={{ p: 1.5, display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                  {remainingCols.map((col) => (
                    <Box
                      key={col.key}
                      sx={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '0.85rem',
                      }}
                    >
                      <Typography variant="body2" sx={{ color: '#64748b', fontWeight: 500, fontSize: '0.82rem' }}>
                        {col.label}:
                      </Typography>
                      <Box sx={{ textAlign: 'right', fontWeight: 500, color: '#334155' }}>
                        {col.render ? col.render(item) : String(item[col.key] ?? '')}
                      </Box>
                    </Box>
                  ))}
                </Box>
              )}

              {/* Expandable details area */}
              {renderExpandedContent && (
                <>
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      px: 1.5,
                      py: 0.85,
                      bgcolor: isExpanded ? '#f1f5f9' : '#f8fafc',
                      cursor: 'pointer',
                      borderTop: '1px solid #e2e8f0',
                      transition: 'background-color 0.2s',
                    }}
                    onClick={() => handleToggleExpand(id)}
                  >
                    <Typography variant="caption" sx={{ fontWeight: 600, color: '#475569' }}>
                      {isExpanded ? 'Ocultar detalles' : 'Ver más detalles'}
                    </Typography>
                    {isExpanded ? (
                      <ExpandMoreIcon sx={{ fontSize: 18, color: '#64748b' }} />
                    ) : (
                      <ChevronRightIcon sx={{ fontSize: 18, color: '#64748b' }} />
                    )}
                  </Box>

                  <Collapse in={isExpanded}>
                    <Box sx={{ p: 1.5, bgcolor: '#ffffff', borderTop: '1px solid #e2e8f0' }}>
                      {renderExpandedContent(item)}
                    </Box>
                  </Collapse>
                </>
              )}
            </Paper>
          );
        })}

        {/* Mobile Context Menu */}
        <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={handleMenuClose}>
          {onEdit && (
            <MenuItem
              onClick={() => {
                if (menuItem) onEdit(menuItem);
                handleMenuClose();
              }}
            >
              Editar
            </MenuItem>
          )}
          {onDelete && (
            <MenuItem
              onClick={() => {
                if (menuItem) onDelete(menuItem);
                handleMenuClose();
              }}
              sx={{ color: 'error.main' }}
            >
              Borrar
            </MenuItem>
          )}
        </Menu>
      </Box>
    );

    if (onRefresh) {
      return <PullToRefresh onRefresh={onRefresh}>{cardList}</PullToRefresh>;
    }

    return cardList;
  }

  // ---------- Desktop Table View (Unchanged) ----------
  return (
    <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
      {/* Header row */}
      <Box
        sx={{
          display: 'flex',
          bgcolor: '#E8E8E8',
          px: 2,
          py: 1.5,
        }}
      >
        {/* Space for expand arrow */}
        <Box sx={{ width: 40, flexShrink: 0 }} />

        {columns.map((col) => (
          <Box
            key={col.key}
            sx={{
              flex: col.width ? `0 0 ${col.width}` : 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Typography variant="subtitle1" sx={{ fontWeight: 'bold', color: '#333' }}>
              {col.label}
            </Typography>
          </Box>
        ))}

        {/* Space for action buttons */}
        <Box sx={{ width: 80, flexShrink: 0 }} />
      </Box>

      {/* Data rows */}
      <Box sx={{ display: 'flex' }}>
        {/* Left green accent stripe */}
        <Box sx={{ width: 4, bgcolor: '#C8E6C9', flexShrink: 0 }} />

        <Box sx={{ flex: 1 }}>
          {data.map((item, index) => {
            const id = String(item[keyField]);
            const isExpanded = expandedId === id;

            return (
              <Box key={id}>
                {index > 0 && <Box sx={{ borderTop: '1px solid #E0E0E0' }} />}

                {/* Row */}
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    px: 2,
                    py: 1.5,
                    cursor: renderExpandedContent ? 'pointer' : 'default',
                    '&:hover': { bgcolor: '#FAFAFA' },
                  }}
                  onClick={() => renderExpandedContent && handleToggleExpand(id)}
                >
                  {/* Expand arrow */}
                  <Box sx={{ width: 36, display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                    {renderExpandedContent &&
                      (isExpanded ? (
                        <ExpandMoreIcon sx={{ color: '#9E9E9E', fontSize: 20 }} />
                      ) : (
                        <ChevronRightIcon sx={{ color: '#9E9E9E', fontSize: 20 }} />
                      ))}
                  </Box>

                  {/* Column values */}
                  {columns.map((col) => (
                    <Box
                      key={col.key}
                      sx={{
                        flex: col.width ? `0 0 ${col.width}` : 1,
                        display: 'flex',
                        alignItems: 'center',
                      }}
                    >
                      {col.render ? (
                        col.render(item)
                      ) : (
                        <Typography variant="body2" sx={{ color: '#333' }}>
                          {String(item[col.key] ?? '')}
                        </Typography>
                      )}
                    </Box>
                  ))}

                  {/* Extra actions + options menu */}
                  <Box
                    sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {extraActions && extraActions(item)}
                    {(onEdit || onDelete) && (
                      <IconButton
                        size="small"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMenuOpen(e, item);
                        }}
                      >
                        <MoreVertIcon />
                      </IconButton>
                    )}
                  </Box>
                </Box>

                {/* Expanded content */}
                {renderExpandedContent && (
                  <Collapse in={isExpanded}>
                    <Box sx={{ px: 4, py: 2, bgcolor: '#FAFAFA', borderTop: '1px solid #F0F0F0' }}>
                      {renderExpandedContent(item)}
                    </Box>
                  </Collapse>
                )}
              </Box>
            );
          })}
        </Box>
      </Box>

      {/* Context menu */}
      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={handleMenuClose}>
        {onEdit && (
          <MenuItem
            onClick={() => {
              if (menuItem) onEdit(menuItem);
              handleMenuClose();
            }}
          >
            Editar
          </MenuItem>
        )}
        {onDelete && (
          <MenuItem
            onClick={() => {
              if (menuItem) onDelete(menuItem);
              handleMenuClose();
            }}
          >
            Borrar
          </MenuItem>
        )}
      </Menu>
    </Paper>
  );
}
