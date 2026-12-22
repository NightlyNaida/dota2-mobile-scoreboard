import React from 'react';
import { asset } from '../utils/asset';

interface EdgeEarHandleProps {
  side: 'left' | 'right';
  iconSrc: string;
  label: string;
  fxClass?: string;
  fxNonce?: number;
  hideChrome?: boolean;
  style?: React.CSSProperties;
  onClick: () => void;
}

const EAR_FILL_D =
  'M13 0C13 6.66667 27 14.1667 34 16.6667C40 19.1667 43 24.1667 43 30V51.6667C43 56.6667 40 62.5 34 65C27 67.5 13 73.3333 13 80H13V0Z';

const EAR_STROKE_D =
  'M13 0C13 6.66667 27 14.1667 34 16.6667C40 19.1667 43 24.1667 43 30V51.6667C43 56.6667 40 62.5 34 65C27 67.5 13 73.3333 13 80';

export const EdgeEarHandle: React.FC<EdgeEarHandleProps> = ({
  side,
  iconSrc,
  label,
  fxClass = '',
  fxNonce = 0,
  hideChrome = false,
  style,
  onClick,
}) => {
  return (
    <button
      type="button"
      className={`ear-handle ear-handle--${side}${hideChrome ? ' is-chromeless' : ''}`}
      style={style}
      onClick={onClick}
      aria-label={label}
      title={label}
    >
      {!hideChrome && (
        <svg
          className="ear-handle__svg"
          viewBox="13 0 30 80"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path className="ear-handle__fill" d={EAR_FILL_D} />
          <path
            className="ear-handle__stroke"
            d={EAR_STROKE_D}
            vectorEffect="non-scaling-stroke"
          />
          {fxClass && (
            <path
              key={fxNonce}
              className={`ear-handle__stroke-fx ${fxClass}`}
              d={EAR_STROKE_D}
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
      )}

      <span className="ear-handle__inner">
        <img src={asset(iconSrc)} alt="" className="ear-handle__ico" />
      </span>
    </button>
  );
};
