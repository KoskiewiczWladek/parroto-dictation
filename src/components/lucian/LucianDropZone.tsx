// Lucian UX/UI Prompt #032 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#032
import { useRef, useState } from 'react';
import './lucian-032.css';

export interface LucianDropZoneProps {
  accept: string;
  fileName?: string;
  idleTitle: string;
  idleSubtitle: string;
  onFileSelect: (file: File) => void;
  inputId: string;
}

export function LucianDropZone({
  accept,
  fileName,
  idleTitle,
  idleSubtitle,
  onFileSelect,
  inputId,
}: LucianDropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const depthRef = useRef(0);
  const [isOver, setIsOver] = useState(false);

  const ext = fileName ? (fileName.split('.').pop() || 'FILE').slice(0, 4).toUpperCase() : '';

  return (
    <div className={`ux u032 ${isOver ? 'is-over' : ''}`.trim()}>
      <button
        type="button"
        className="u032-zone"
        onClick={() => inputRef.current?.click()}
        onDragEnter={(e) => {
          e.preventDefault();
          depthRef.current += 1;
          setIsOver(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
        }}
        onDragLeave={() => {
          depthRef.current -= 1;
          if (depthRef.current <= 0) {
            depthRef.current = 0;
            setIsOver(false);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          depthRef.current = 0;
          setIsOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) onFileSelect(file);
        }}
      >
        <svg className="u032-dash" aria-hidden="true">
          <rect width="100%" height="100%" rx="19" />
        </svg>
        <span className="u032-orb" aria-hidden="true">
          <svg viewBox="0 0 28 28">
            <path d="M8.5 20.5H7a5 5 0 0 1-.6-10 7 7 0 0 1 13.4-1.6A5.5 5.5 0 0 1 21 20.5h-1.5M14 13v10M10.5 16.5L14 13l3.5 3.5" />
          </svg>
        </span>
        <b>
          {idleTitle} <em>chọn file</em>
        </b>
        <small>{idleSubtitle}</small>
      </button>

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        className="u032-file"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFileSelect(file);
          e.target.value = '';
        }}
      />

      {fileName && (
        <div className="u032-done" role="status" aria-live="polite">
          <span className="u032-done-ic" aria-hidden="true">
            {ext}
          </span>
          <span className="u032-done-meta">
            <b>{fileName}</b>
            <small>Đã chọn file sẵn sàng</small>
          </span>
          <span className="u032-done-check" aria-hidden="true">
            <svg viewBox="0 0 16 16">
              <path d="M3.5 8.4l3 3 6-6.4" />
            </svg>
          </span>
        </div>
      )}
    </div>
  );
}
