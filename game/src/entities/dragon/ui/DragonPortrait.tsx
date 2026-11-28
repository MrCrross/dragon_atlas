import type { ImgHTMLAttributes, ReactNode } from 'react';
import { age, game, type Dragon } from '../../game/@x/dragon';

interface PortraitProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  species: string;
  level?: number;
}

export function DragonPortrait({ species, level, alt = '', ...image }: PortraitProps) {
  const definition = game.SPECIES[species];
  const src = level === undefined ? definition.sprite : age.sprite(definition, level);
  return <img {...image} src={src} alt={alt} />;
}

interface IdentityProps {
  dragon: Dragon;
  portraitClassName?: string;
  captionClassName?: string;
  children?: ReactNode;
}

export function DragonIdentity({ dragon, portraitClassName, captionClassName, children }: IdentityProps) {
  return (
    <>
      <DragonPortrait className={portraitClassName} species={dragon.species} level={dragon.level} />
      <span className={captionClassName}>
        <strong>{game.dragonLabel(dragon)}</strong> <small>{children}</small>
      </span>
    </>
  );
}
