import {
  AlertOctagon,
  AlertTriangle,
  Building2,
  Droplets,
  Footprints,
  HelpCircle,
  LightbulbOff,
  Route,
  TrafficCone,
  Trash2,
  Waves,
  Wrench,
} from 'lucide-react';

const ICON_MAP = {
  Route,
  AlertOctagon,
  LightbulbOff,
  Droplets,
  Waves,
  Trash2,
  Footprints,
  Building2,
  TrafficCone,
  Wrench,
  HelpCircle,
  AlertTriangle,
};

export function CategoryIcon({ name, size = 20 }) {
  const Icon = ICON_MAP[name] || AlertTriangle;
  return <Icon size={size} aria-hidden="true" />;
}
