function Icon({ children, className = 'size-5', viewBox = '0 0 24 24', ...props }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      viewBox={viewBox}
      {...props}
    >
      {children}
    </svg>
  );
}

export function LogoMark({ className = 'size-9' }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 40 40" fill="none">
      <rect width="40" height="40" rx="11" fill="currentColor" />
      <path
        d="M13.25 9.5h10.2l5.05 5.05V30a1 1 0 0 1-1 1h-14.25a1 1 0 0 1-1-1V10.5a1 1 0 0 1 1-1Z"
        stroke="#fffdf8"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M23.15 9.75v5.2h5.1" stroke="#fffdf8" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M16.25 20h7.25M16.25 24.25h5.05" stroke="#fffdf8" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="27.75" cy="27.75" r="5.25" fill="currentColor" />
      <path d="m25.6 27.8 1.5 1.45 2.85-3" stroke="#fffdf8" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export const FileIcon = (props) => (
  <Icon {...props}>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
    <path d="M14 2v6h6M9 13h6M9 17h4" />
  </Icon>
);

export const FolderIcon = (props) => (
  <Icon {...props}>
    <path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2.25h8.5A1.5 1.5 0 0 1 21 9.75v7.75a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5Z" />
  </Icon>
);

export const UploadIcon = (props) => (
  <Icon {...props}>
    <path d="M12 16V4M7.5 8.5 12 4l4.5 4.5" />
    <path d="M4 15.5v2.75A1.75 1.75 0 0 0 5.75 20h12.5A1.75 1.75 0 0 0 20 18.25V15.5" />
  </Icon>
);

export const CheckIcon = (props) => (
  <Icon {...props}>
    <path d="m5 12.5 4.25 4.25L19 7" />
  </Icon>
);

export const CheckCircleIcon = (props) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="m8 12.3 2.6 2.6 5.4-5.6" />
  </Icon>
);

export const AlertTriangleIcon = (props) => (
  <Icon {...props}>
    <path d="M10.2 4.25 2.7 17.3A2 2 0 0 0 4.44 20h15.12a2 2 0 0 0 1.74-2.7L13.8 4.25a2.08 2.08 0 0 0-3.6 0Z" />
    <path d="M12 9v4.5M12 16.8v.1" />
  </Icon>
);

export const XIcon = (props) => (
  <Icon {...props}>
    <path d="m6 6 12 12M18 6 6 18" />
  </Icon>
);

export const XCircleIcon = (props) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="m9 9 6 6M15 9l-6 6" />
  </Icon>
);

export const ChevronDownIcon = (props) => (
  <Icon {...props}>
    <path d="m6.5 9.25 5.5 5.5 5.5-5.5" />
  </Icon>
);

export const ArrowLeftIcon = (props) => (
  <Icon {...props}>
    <path d="M19 12H5M11 18l-6-6 6-6" />
  </Icon>
);

export const ArrowRightIcon = (props) => (
  <Icon {...props}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Icon>
);

export const PlusIcon = (props) => (
  <Icon {...props}>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);

export const TrashIcon = (props) => (
  <Icon {...props}>
    <path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l.8 12.5a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4L17.5 7" />
    <path d="M10 11v5.5M14 11v5.5" />
  </Icon>
);

export const ShieldCheckIcon = (props) => (
  <Icon {...props}>
    <path d="M12 3 5 6v5.1c0 4.35 2.8 8.2 7 9.9 4.2-1.7 7-5.55 7-9.9V6Z" />
    <path d="m8.75 12.1 2.1 2.1 4.4-4.65" />
  </Icon>
);

export const LockIcon = (props) => (
  <Icon {...props}>
    <rect x="4.5" y="10" width="15" height="10.5" rx="2" />
    <path d="M8 10V7.5a4 4 0 0 1 8 0V10M12 14v2.5" />
  </Icon>
);

export const SpinnerIcon = ({ className = 'size-5', ...props }) => (
  <svg
    aria-hidden="true"
    className={`animate-spin ${className}`}
    viewBox="0 0 24 24"
    fill="none"
    {...props}
  >
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.18" strokeWidth="2.5" />
    <path
      d="M21 12a9 9 0 0 0-9-9"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
  </svg>
);

export const InfoIcon = (props) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 7.8v.1" />
  </Icon>
);

export const ReceiptIcon = (props) => (
  <Icon {...props}>
    <path d="M5 3.5h14v17l-2.5-1.75L14 20.5l-2-1.5-2 1.5-2.5-1.75L5 20.5Z" />
    <path d="M9 8h6M9 12h6M9 16h3.5" />
  </Icon>
);

export const LayersIcon = (props) => (
  <Icon {...props}>
    <path d="m12 3 9 5-9 5-9-5Z" />
    <path d="m3.5 12 8.5 4.75L20.5 12M3.5 16l8.5 4.75L20.5 16" />
  </Icon>
);

export const PencilIcon = (props) => (
  <Icon {...props}>
    <path d="m4 20 4.3-1 10.9-10.9a1.8 1.8 0 0 0 0-2.55l-.75-.75a1.8 1.8 0 0 0-2.55 0L5 15.7Z" />
    <path d="m14.8 5.9 3.3 3.3" />
  </Icon>
);
