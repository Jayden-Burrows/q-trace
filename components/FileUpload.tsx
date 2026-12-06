"use client"
import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useDropzone, FileRejection } from 'react-dropzone';
import { UploadIcon } from "@/components/icons";

interface SingleFileDropzoneProps {
    onFileSelect: (file: File | null) => void;
    disabled?: boolean;
}

// The image never leaves the browser (the QR code is decoded locally), so this limit is
// only a guard. It is generous because phone photos are often 5 MB or more.
const MAX_SIZE = 20 * 1024 * 1024; // 20MB
const ACCEPT = {
    "image/png": [] as string[],
    "image/jpeg": [] as string[],
    "image/webp": [] as string[],
};
const ACCEPTED_TYPES = Object.keys(ACCEPT);
const TOO_LARGE_MSG = "That image is over 20 MB. Try a smaller or cropped one.";
const BAD_TYPE_MSG = "Use a PNG, JPG, or WebP image.";

const PRIMARY_BUTTON =
    "inline-flex min-h-[44px] items-center justify-center rounded-full bg-ink px-6 font-bold text-lime transition-opacity disabled:cursor-wait disabled:opacity-50";
const SECONDARY_BUTTON =
    "inline-flex min-h-[44px] items-center justify-center rounded-full border-2 border-ink bg-surface px-6 font-bold transition-colors enabled:hover:bg-quiet-wash disabled:cursor-wait disabled:opacity-50";

// The "Use camera" button is only offered on touch devices. On a computer the capture
// attribute is ignored, so the button would just open the file picker a second time.
const TOUCH_QUERY = "(pointer: coarse)";
function subscribeToTouch(onChange: () => void) {
    const query = window.matchMedia(TOUCH_QUERY);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
}
const isTouchDevice = () => window.matchMedia(TOUCH_QUERY).matches;

function checkFile(file: File): string | null {
    if (!ACCEPTED_TYPES.includes(file.type)) return BAD_TYPE_MSG;
    if (file.size > MAX_SIZE) return TOO_LARGE_MSG;
    return null;
}

function describeRejection(rejection: FileRejection): string {
    let error = rejection.errors[0];
    switch (error?.code) {
        case "file-too-large":
            return TOO_LARGE_MSG;
        case "file-invalid-type":
            return BAD_TYPE_MSG;
        case "too-many-files":
            return "Add one image at a time.";
        default:
            return error?.message ?? "That file can not be used.";
    }
}

export default function SingleFileDropzone({ onFileSelect, disabled = false }: SingleFileDropzoneProps) {
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const cameraInput = useRef<HTMLInputElement>(null);
    const hasTouch = useSyncExternalStore(subscribeToTouch, isTouchDevice, () => false);

    const acceptFile = useCallback((file: File) => {
        setErrorMessage(null);
        setSelectedFile(file);
        onFileSelect(file);
    }, [onFileSelect])

    const onDrop = useCallback(
        (acceptedFiles: File[], fileRejections: FileRejection[]) => {
            // Handle rejections (e.g., user dropped multiple files or wrong file type)
            if (fileRejections.length > 0) {
                setErrorMessage(describeRejection(fileRejections[0]));
                return;
            }

            // Grab the single accepted file
            if (acceptedFiles.length > 0) {
                acceptFile(acceptedFiles[0]);
            }
        },
        [acceptFile]
    );

    // getRootProps: props for the outer dropzone container (drag-and-drop events)
    // getInputProps: props for the hidden <input type="file" /> behind the "Choose a file" button
    // isDragActive: whether a file is currently being dragged over the dropzone
    // open: opens the file dialog. noClick/noKeyboard turn off "click anywhere in the box",
    //      so the buttons are the only way in and they don't fight with the box.
    const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
        onDrop,
        multiple: false,
        maxFiles: 1,
        accept: ACCEPT,
        maxSize: MAX_SIZE,
        disabled,
        noClick: true,
        noKeyboard: true,
    });

    // The camera has its own input: with `capture` set, phones open the camera directly
    // and skip the photo library, so it can't be the same input as "Choose a file".
    function handleCamera(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        e.target.value = ""; // so taking the same photo again still counts as a change
        if (!file) return;

        const problem = checkFile(file);
        if (problem) {
            setErrorMessage(problem);
            return;
        }
        acceptFile(file);
    }

    useEffect(() => {
        if (disabled) return;

        function handlePaste(e: ClipboardEvent) {
            const file = Array.from(e.clipboardData?.files ?? []).find(f => {
                return ACCEPTED_TYPES.includes(f.type);
            });
            if (!file) return;

            e.preventDefault();
            if (file.size > MAX_SIZE) {
                setErrorMessage(TOO_LARGE_MSG);
                return;
            }

            acceptFile(file);
        }

        document.addEventListener("paste", handlePaste);
        return () => document.removeEventListener("paste", handlePaste);
    }, [acceptFile, disabled]);

    useEffect(() => {
        if (!selectedFile) return;
        const url = URL.createObjectURL(selectedFile);
        setPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [selectedFile]);

    const handleRemoveFile = () => {
        setSelectedFile(null);
        setPreviewUrl(null);
        setErrorMessage(null);
        onFileSelect(null);
    };

    const boxClass = [
        "rounded-3xl border-2 border-dashed px-5 py-10 text-center transition-colors sm:px-8 sm:py-12",
        isDragActive ? "border-ink bg-lime-wash" : "border-line bg-surface",
        disabled ? "opacity-60" : "",
    ].join(" ");

    return (
        <div>
            <div {...getRootProps({ className: boxClass })}>
                <input {...getInputProps()} />
                <input
                    ref={cameraInput}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    hidden
                    onChange={handleCamera}
                />

                {selectedFile ? (
                    <div className="flex items-center gap-4 text-left">
                        {previewUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                                src={previewUrl}
                                alt="Preview of the selected QR code"
                                className="size-16 shrink-0 rounded-xl border border-line bg-white object-contain"
                            />
                        )}
                        <div className="min-w-0 flex-1">
                            <p className="truncate font-bold">{selectedFile.name}</p>
                            <p className="text-sm text-muted">{(selectedFile.size / 1024).toFixed(1)} KB</p>
                        </div>
                        <button
                            type="button"
                            onClick={handleRemoveFile}
                            disabled={disabled}
                            className="inline-flex min-h-[44px] shrink-0 items-center rounded-full border-2 border-ink bg-surface px-5 font-bold transition-colors enabled:hover:bg-quiet-wash disabled:opacity-50"
                        >
                            Remove
                        </button>
                    </div>
                ) : (
                    <div className="flex flex-col items-center">
                        <span className="grid size-14 place-items-center rounded-2xl bg-ink text-lime">
                            <UploadIcon />
                        </span>
                        <p className="mt-5 font-serif text-2xl">
                            {isDragActive ? "Drop the image here" : "Drop a QR image here"}
                        </p>
                        <p className="mt-2 max-w-sm text-muted">
                            PNG, JPG or WebP, up to 20 MB. The code is read in your browser; only the link is sent out.
                        </p>
                        <div className="mt-6 flex flex-wrap justify-center gap-3">
                            <button type="button" onClick={open} disabled={disabled} className={PRIMARY_BUTTON}>
                                Choose a file
                            </button>
                            {hasTouch && (
                                <button
                                    type="button"
                                    onClick={() => cameraInput.current?.click()}
                                    disabled={disabled}
                                    className={SECONDARY_BUTTON}
                                >
                                    Use camera
                                </button>
                            )}
                        </div>
                        {!hasTouch && (
                            <p className="mt-4 text-sm text-muted">Or paste an image with Ctrl+V or Cmd+V.</p>
                        )}
                    </div>
                )}
            </div>

            {errorMessage && (
                <p role="alert" className="mt-3 font-bold text-alarm-ink">
                    {errorMessage}
                </p>
            )}
        </div>
    );
};
