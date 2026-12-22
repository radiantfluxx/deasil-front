// The hamburger at the end of the header: theme and share, each a section that expands in
// place. On phones it also holds the page links, which don't fit in the bar.

'use client'

import * as React from 'react';
import Link from 'next/link';
import Box from '@mui/material/Box';
import Collapse from '@mui/material/Collapse';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Popover from '@mui/material/Popover';
import CheckIcon from '@mui/icons-material/Check';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DarkMode from '@mui/icons-material/DarkMode';
import EmailIcon from '@mui/icons-material/Email';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import LightMode from '@mui/icons-material/LightMode';
import MenuIcon from '@mui/icons-material/Menu';
import PrintIcon from '@mui/icons-material/Print';
import ShareIcon from '@mui/icons-material/Share';
import { ThemeModeContext } from './layout';
import { themeColors, themeLabel, themeNames } from './theme';

type SectionName = 'theme' | 'share';

function Section({ label, icon, open, onToggle, children }: {
  label: string;
  icon: React.ReactNode;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <>
      <ListItemButton onClick={onToggle} aria-expanded={open}>
        <ListItemIcon sx={{ minWidth: 36 }}>{icon}</ListItemIcon>
        <ListItemText primary={label} />
        {open ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
      </ListItemButton>
      <Collapse in={open}>{children}</Collapse>
    </>
  );
}

function Option({ label, icon, selected, onClick }: {
  label: string;
  icon: React.ReactNode;
  selected?: boolean;
  onClick: () => void;
}) {
  return (
    <ListItemButton dense selected={selected} aria-pressed={selected} onClick={onClick} sx={{ pl: 4 }}>
      <ListItemIcon sx={{ minWidth: 32 }}>{icon}</ListItemIcon>
      <ListItemText primary={label} />
      {selected && <CheckIcon fontSize="small" />}
    </ListItemButton>
  );
}

export default function SiteMenu({ links }: { links: { label: string; href: string }[] }) {
  const { mode, setMode, themeName, setThemeName } = React.useContext(ThemeModeContext);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const [open, setOpen] = React.useState(false);
  const [section, setSection] = React.useState<SectionName | null>(null);

  const close = () => setOpen(false);
  const sectionProps = (name: SectionName) => ({
    label: name,
    open: section === name,
    onToggle: () => setSection((s) => (s === name ? null : name)),
  });

  const copyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    close();
  };
  const email = () => {
    window.location.href = `mailto:?subject=${encodeURIComponent(document.title)}&body=${encodeURIComponent(window.location.href)}`;
    close();
  };
  const print = () => {
    close();
    // Let the menu finish closing, or it ends up on the printed page.
    setTimeout(() => window.print(), 300);
  };

  return (
    <>
      <IconButton ref={buttonRef} size="large" edge="end" color="inherit"
        aria-label="menu" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}
        sx={{ '&:hover': { backgroundColor: 'transparent' }, '&:active': { backgroundColor: 'transparent' } }}
      >
        <MenuIcon />
      </IconButton>

      <Popover
        open={open}
        onClose={close}
        anchorEl={() => buttonRef.current!}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { width: 320, maxWidth: 'calc(100vw - 32px)' } } }}
      >
        <List component="div">
          {links.map((item) => (
            <ListItemButton key={item.label} component={Link} href={item.href} onClick={close}>
              <ListItemText primary={item.label} />
            </ListItemButton>
          ))}
          {links.length > 0 && <Divider sx={{ my: 1 }} />}

          <Section {...sectionProps('theme')} icon={mode === 'dark' ? <DarkMode fontSize="small" /> : <LightMode fontSize="small" />}>
            {/* Picking a theme leaves the menu open, so they can be compared. */}
            {themeNames.map((name) => {
              const colors = themeColors(name, mode);
              return (
                <Option key={name} label={themeLabel(name)} selected={name === themeName} onClick={() => setThemeName(name)}
                  icon={
                    <Box component="span" sx={{
                      width: 20, height: 20, borderRadius: '50%', border: '1px solid', borderColor: 'text.secondary',
                      background: `linear-gradient(135deg, ${colors.background} 50%, ${colors.primary} 50%)`,
                    }} />
                  }
                />
              );
            })}
            <Divider sx={{ my: 1 }} />
            <Option label="Light" icon={<LightMode fontSize="small" />} selected={mode === 'light'} onClick={() => setMode('light')} />
            <Option label="Dark" icon={<DarkMode fontSize="small" />} selected={mode === 'dark'} onClick={() => setMode('dark')} />
          </Section>
          <Section {...sectionProps('share')} icon={<ShareIcon fontSize="small" />}>
            <Option label="Copy link" icon={<ContentCopyIcon fontSize="small" />} onClick={copyLink} />
            <Option label="Send email" icon={<EmailIcon fontSize="small" />} onClick={email} />
            <Option label="Print / Save PDF" icon={<PrintIcon fontSize="small" />} onClick={print} />
          </Section>
        </List>
      </Popover>
    </>
  );
}
