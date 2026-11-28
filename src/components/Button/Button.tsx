import { createElement, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { Icon, type IconName } from '../Icon/Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent';

export interface ButtonProps
  extends
    Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'>,
    Pick<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'target' | 'rel'> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  icon?: IconName;
  iconRight?: IconName;
  block?: boolean;
  /** Render as this tag instead of button/a. */
  as?: string;
  type?: 'button' | 'submit' | 'reset';
  children?: ReactNode;
}

/** Rounded-rectangle button with rest shadow, 1px hover lift and 1px press sink. */
export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  iconRight,
  children,
  className,
  block,
  as,
  href,
  type,
  ...rest
}: ButtonProps) {
  const tag = as || (href ? 'a' : 'button');
  const isz = size === 'lg' ? 22 : size === 'sm' ? 16 : 18;
  const props: Record<string, unknown> = {
    ...rest,
    href,
    className: cx('tt-btn', 'tt-btn--' + variant, 'tt-btn--' + size, block && 'tt-btn--block', className),
  };
  if (tag === 'button') props.type = type || 'button';
  return createElement(
    tag,
    props,
    icon ? <Icon name={icon} size={isz} /> : null,
    children != null ? <span className="tt-btn__label">{children}</span> : null,
    iconRight ? <Icon name={iconRight} size={isz} /> : null,
  );
}
