import classnames from "classnames";
import React, { ButtonHTMLAttributes, MouseEventHandler, ReactNode } from "react";
import Txt, { TxtSize } from "~/components/ui/txt";

export enum ButtonSize {
  TINY,
  SMALL,
  MEDIUM,
  LARGE,
}

const ButtonTxtSizes = {
  [ButtonSize.TINY]: TxtSize.SMALL,
  [ButtonSize.SMALL]: TxtSize.SMALL,
  [ButtonSize.MEDIUM]: TxtSize.MEDIUM,
  [ButtonSize.LARGE]: TxtSize.MEDIUM,
};

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  primary?: boolean;
  outlined?: boolean;
  void?: boolean;
  size?: ButtonSize;
  onClick?: MouseEventHandler;
  className?: string;
  disabled?: boolean;
  children?: ReactNode;
  text?: string;
}

export default function Button(props: Props) {
  const {
    primary = false,
    outlined = false,
    void: void_,
    size = ButtonSize.MEDIUM,
    onClick,
    className,
    text,
    children,
    disabled,
    ...attributes
  } = props;

  return (
    <button
      className={classnames("btn", className, {
        "btn-primary": primary,
        "btn-quiet": outlined || void_,
        "btn-small": size === ButtonSize.TINY || size === ButtonSize.SMALL,
      })}
      disabled={disabled}
      onClick={onClick}
      {...attributes}
    >
      {text && <Txt className="nowrap" multiline={false} size={ButtonTxtSizes[size]} value={text} />}
      {!text && children}
    </button>
  );
}
