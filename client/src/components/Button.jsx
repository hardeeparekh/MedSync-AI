import React from 'react';
import Loader from './Loader';

const Button = ({
    children,
    isLoading = false,
    disabled = false,
    className = '',
    variant = 'primary',
    type = 'button',
    onClick,
    ...props
}) => {
    const baseClasses = "relative flex items-center justify-center rounded-xl transition-all font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 disabled:opacity-50 disabled:cursor-not-allowed";

    const variants = {
        primary: "bg-teal-600 hover:bg-teal-700 text-white shadow-sm",
        secondary: "bg-white hover:bg-slate-50 text-slate-700 border border-slate-300",
        outline: "bg-transparent border border-slate-300 text-slate-600 hover:text-slate-900 hover:border-slate-400",
        danger: "bg-red-600 hover:bg-red-700 text-white shadow-sm",
        success: "bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm",
        ghost: "bg-transparent hover:bg-slate-100 text-slate-600 hover:text-slate-900"
    };

    const sizeClasses = "px-6 py-3"; // Default padding, can be overridden by className

    return (
        <button
            type={type}
            className={`${baseClasses} ${variants[variant] || variants.primary} ${sizeClasses} ${className}`}
            disabled={disabled || isLoading}
            onClick={onClick}
            {...props}
        >
            {isLoading && (
                <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
                    <Loader size="sm" color="white" />
                </span>
            )}
            <span className={`flex items-center space-x-2 ${isLoading ? 'invisible' : ''}`}>
                {children}
            </span>
        </button>
    );
};

export default Button;
