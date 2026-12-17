import React, { useEffect, useRef } from "react";

type ModalProps = {
    id: string;
    show: boolean;
    onClose: () => void;
    children: React.ReactNode;
};

export const Modal: React.FC<ModalProps> = ({ id, show, onClose, children }) => {
    const content = useRef<HTMLDivElement>(null);
    const close = useRef(onClose);
    close.current = onClose;
    useEffect(() => {
        if (!show) return;
        const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        content.current?.focus();
        const handleKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") { event.stopPropagation(); close.current(); }
            if (event.key !== "Tab") return;
            const focusable = content.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex='0']");
            if (!focusable?.length) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (event.shiftKey && (document.activeElement === first || document.activeElement === content.current)) {
                event.preventDefault(); last.focus();
            } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === content.current)) {
                event.preventDefault(); first.focus();
            }
        };
        document.addEventListener("keydown", handleKey);
        return () => { document.removeEventListener("keydown", handleKey); previous?.focus(); };
    }, [show]);
    if (!show) {
        return null;
    }

    return (
        <div id={id} className="gz-modal-backdrop" onClick={onClose}>
            <div ref={content} className="gz-modal-content" role="dialog" aria-modal="true" aria-label="Помощник записи к врачу" tabIndex={-1} onClick={(e) => e.stopPropagation()}>
                {children}
            </div>
        </div>
    );
};
