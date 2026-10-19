import { Typography, Box } from '@mui/material';

interface BreadcrumbProps {
  items: string[];
}

/**
 * Informational-only breadcrumb displayed in the top-right of the content area.
 * Renders items stacked vertically with a decorative line above, matching the
 * design mockup ("Inicio" / "Instancias").
 */
export const Breadcrumb = ({ items }: BreadcrumbProps) => (
  <Box sx={{ display: { xs: 'none', md: 'flex' }, flexDirection: 'column', alignItems: 'flex-end' }}>
    {/* Decorative top line */}
    <Box sx={{ width: 60, borderBottom: '2px solid #333', mb: 0.5 }} />

    {items.map((item, index) => (
      <Typography
        key={index}
        variant="body2"
        sx={{
          fontWeight: index === 0 ? 600 : 400,
          color: '#333',
          lineHeight: 1.6,
        }}
      >
        {item}
      </Typography>
    ))}
  </Box>
);
