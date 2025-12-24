import { useEffect, useCallback, useState } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import './App.css'

const FILES_STORAGE_KEY = 'text-editor-files'
const CURRENT_FILE_KEY = 'text-editor-current-file'

interface FileData {
  id: string
  name: string
  createdAt: number
  updatedAt: number
}

interface ValidationResult {
  isValid: boolean
  error?: string
}

// Validate filename according to rules
const validateFilename = (filename: string, existingFiles: FileData[], excludeFileId?: string): ValidationResult => {
  // Trim whitespace
  const trimmedName = filename.trim()

  // Check if empty
  if (!trimmedName) {
    return { isValid: false, error: 'Filename cannot be empty' }
  }

  // Check if starts with special characters
  const specialChars = '!@#$%^&*()[]{}|;:,.<>?/~`"\''
  if (specialChars.includes(trimmedName.charAt(0))) {
    return { isValid: false, error: 'Filename cannot start with special characters' }
  }

  // Check for duplicates (case-insensitive)
  const isDuplicate = existingFiles.some(file =>
    file.name.toLowerCase() === trimmedName.toLowerCase() &&
    file.id !== excludeFileId
  )

  if (isDuplicate) {
    return { isValid: false, error: 'A file with this name already exists' }
  }

  return { isValid: true }
}

function App() {
  const [files, setFiles] = useState<FileData[]>([])
  const [currentFileId, setCurrentFileId] = useState<string | null>(null)
  const [isRenaming, setIsRenaming] = useState<string | null>(null)
  const [renameError, setRenameError] = useState<string | null>(null)
  const [saveStatus, setSaveStatus] = useState<string>('')
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false)

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({
        placeholder: 'Start typing...',
      }),
    ],
    content: '',
    editorProps: {
      attributes: {
        class: 'prose prose-lg max-w-none focus:outline-none',
      },
    },
  })

  // Load files from localStorage
  const loadFiles = useCallback(() => {
    try {
      const storedFiles = localStorage.getItem(FILES_STORAGE_KEY)
      const storedCurrentFile = localStorage.getItem(CURRENT_FILE_KEY)

      if (storedFiles) {
        const parsedFiles = JSON.parse(storedFiles) as FileData[]
        setFiles(parsedFiles)

        // Set current file, or default to first file if none selected
        if (storedCurrentFile && parsedFiles.find(f => f.id === storedCurrentFile)) {
          setCurrentFileId(storedCurrentFile)
        } else if (parsedFiles.length > 0) {
          setCurrentFileId(parsedFiles[0].id)
        }
      } else {
        // Create default file if no files exist
        const defaultFile: FileData = {
          id: 'default',
          name: 'Untitled Document',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        }
        setFiles([defaultFile])
        setCurrentFileId(defaultFile.id)
        localStorage.setItem(FILES_STORAGE_KEY, JSON.stringify([defaultFile]))
        localStorage.setItem(CURRENT_FILE_KEY, defaultFile.id)
      }
    } catch (error) {
      console.error('Error loading files:', error)
      // Fallback to default file
      const defaultFile: FileData = {
        id: 'default',
        name: 'Untitled Document',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }
      setFiles([defaultFile])
      setCurrentFileId(defaultFile.id)
    }
  }, [])

  // Save files to localStorage
  const saveFiles = useCallback((updatedFiles: FileData[]) => {
    localStorage.setItem(FILES_STORAGE_KEY, JSON.stringify(updatedFiles))
    setFiles(updatedFiles)
  }, [])

  // Create new file
  const createNewFile = useCallback(() => {
    // Generate a unique filename
    let baseName = 'Untitled Document'
    let counter = 1
    let filename = baseName

    while (validateFilename(filename, files).isValid === false) {
      counter++
      filename = `${baseName} ${counter}`
    }

    const newFile: FileData = {
      id: `file_${Date.now()}`,
      name: filename,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }
    const updatedFiles = [...files, newFile]
    saveFiles(updatedFiles)
    setCurrentFileId(newFile.id)

    // Clear editor content for new file
    if (editor) {
      editor.commands.setContent('')
    }
  }, [files, saveFiles, editor])

  // Rename file
  const renameFile = useCallback((fileId: string, newName: string) => {
    const validation = validateFilename(newName, files, fileId)

    if (!validation.isValid) {
      setRenameError(validation.error || 'Invalid filename')
      return
    }

    const updatedFiles = files.map(file =>
      file.id === fileId
        ? { ...file, name: newName.trim(), updatedAt: Date.now() }
        : file
    )
    saveFiles(updatedFiles)
    setIsRenaming(null)
    setRenameError(null)
  }, [files, saveFiles])

  // Delete file
  const deleteFile = useCallback((fileId: string) => {
    if (files.length <= 1) return // Don't delete the last file

    const updatedFiles = files.filter(file => file.id !== fileId)
    saveFiles(updatedFiles)

    if (currentFileId === fileId) {
      setCurrentFileId(updatedFiles[0]?.id || null)
    }
  }, [files, currentFileId, saveFiles])

  // Switch to file
  const switchToFile = useCallback((fileId: string) => {
    setCurrentFileId(fileId)
    localStorage.setItem(CURRENT_FILE_KEY, fileId)

    // Load content for the selected file
    const fileContent = localStorage.getItem(`text-editor-content-${fileId}`)
    if (editor && fileContent) {
      try {
        editor.commands.setContent(fileContent)
      } catch (error) {
        console.error('Error loading file content:', error)
        editor.commands.setContent('')
      }
    } else if (editor) {
      editor.commands.setContent('')
    }
  }, [editor])

  // Load files on mount
  useEffect(() => {
    loadFiles()
  }, [loadFiles])

  // Load content when current file changes
  useEffect(() => {
    if (editor && currentFileId) {
      const fileContent = localStorage.getItem(`text-editor-content-${currentFileId}`)
      if (fileContent) {
        try {
          editor.commands.setContent(fileContent)
        } catch (error) {
          console.error('Error loading file content:', error)
          editor.commands.setContent('')
        }
      } else {
        editor.commands.setContent('')
      }
    }
  }, [editor, currentFileId])

  // Show save status text
  const showSaveStatus = useCallback((message: string) => {
    setSaveStatus(message)
    // Clear the status after 3 seconds
    setTimeout(() => {
      setSaveStatus('')
    }, 3000)
  }, [])

  // Save content to localStorage
  const saveContent = useCallback((showIndicator = false, isAutoSave = false) => {
    if (editor && currentFileId) {
      const content = editor.getHTML()
      localStorage.setItem(`text-editor-content-${currentFileId}`, content)

      // Update file's updatedAt timestamp
      const updatedFiles = files.map(file =>
        file.id === currentFileId
          ? { ...file, updatedAt: Date.now() }
          : file
      )
      saveFiles(updatedFiles)

      // Show save status
      if (showIndicator) {
        showSaveStatus(isAutoSave ? 'Auto-saving...' : 'Saved')
      }
    }
  }, [editor, currentFileId, files, saveFiles, showSaveStatus])

  // Handle Ctrl+S keyboard shortcut
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 's') {
        event.preventDefault()
        saveContent(true) // Show indicator on manual save
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [saveContent])

  // Auto-save on content change (debounced)
  useEffect(() => {
    if (!editor) return

    let timeoutId: number

    const handleUpdate = () => {
      clearTimeout(timeoutId)
      timeoutId = setTimeout(() => {
        saveContent()
      }, 1000) // Auto-save after 1 second of inactivity
    }

    editor.on('update', handleUpdate)

    return () => {
      clearTimeout(timeoutId)
      editor.off('update', handleUpdate)
    }
  }, [editor, saveContent])

  // Auto-save every 5 seconds regardless of activity
  useEffect(() => {
    if (!editor || !currentFileId) return

    const intervalId = setInterval(() => {
      saveContent(true, true) // Show indicator and mark as auto-save
    }, 5000) // Auto-save every 5 seconds

    return () => {
      clearInterval(intervalId)
    }
  }, [editor, currentFileId, saveContent])

  if (!editor) {
    return null
  }

  const currentFile = files.find(f => f.id === currentFileId)

  return (
    <div className="editor-container">
      {/* Mobile Overlay */}
      {isSidebarOpen && (
        <div
          className="mobile-overlay"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* File Sidebar */}
      <div className={`file-sidebar ${isSidebarOpen ? 'mobile-open' : ''}`}>
        <div className="file-sidebar-header">
          <h3>Files</h3>
          <button
            onClick={createNewFile}
            title="New File"
            className="new-file-button"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
              <path d="M8 2a.5.5 0 0 1 .5.5v5h5a.5.5 0 0 1 0 1h-5v5a.5.5 0 0 1-1 0v-5h-5a.5.5 0 0 1 0-1h5v-5A.5.5 0 0 1 8 2Z"/>
            </svg>
          </button>
        </div>
        <div className="file-list">
          {files.map((file) => (
            <div
              key={file.id}
              className={`file-item ${file.id === currentFileId ? 'active' : ''}`}
            >
              {isRenaming === file.id ? (
                <div className="rename-container">
                  <div className="file-icon-wrapper">
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" className="file-icon">
                      <path d="M9.293 0H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V4.707A1 1 0 0 0 13.707 4L10 .293A1 1 0 0 0 9.293 0zM9.5 3.5v-2l3 3h-2a1 1 0 0 1-1-1z"/>
                    </svg>
                  </div>
                  <input
                    type="text"
                    defaultValue={file.name}
                    onBlur={(e) => renameFile(file.id, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        renameFile(file.id, e.currentTarget.value)
                      } else if (e.key === 'Escape') {
                        setIsRenaming(null)
                        setRenameError(null)
                      }
                    }}
                    onChange={() => setRenameError(null)} // Clear error on typing
                    autoFocus
                    className={`file-rename-input ${renameError ? 'error' : ''}`}
                  />
                  {renameError && (
                    <div className="rename-error">
                      {renameError}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="file-icon-wrapper">
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" className="file-icon">
                      <path d="M9.293 0H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V4.707A1 1 0 0 0 13.707 4L10 .293A1 1 0 0 0 9.293 0zM9.5 3.5v-2l3 3h-2a1 1 0 0 1-1-1z"/>
                    </svg>
                  </div>
                  <span
                    className="file-name"
                    onClick={() => switchToFile(file.id)}
                  >
                    {file.name}
                  </span>
                  <div className="file-actions">
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        setIsRenaming(file.id)
                        setRenameError(null)
                      }}
                      title="Rename"
                      className="file-action-button"
                    >
                      ✏️
                    </button>
                    {files.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          deleteFile(file.id)
                        }}
                        title="Delete"
                        className="file-action-button delete"
                      >
                        🗑️
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Main Editor Area */}
      <div className="main-editor-area">
        <div className="editor-toolbar">
          <button
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className="mobile-menu-button"
            title="Toggle Files"
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 10a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 15a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" />
            </svg>
          </button>
          <div className="current-file-info">
            <span className="current-file-name">
              {currentFile?.name || 'No file selected'}
            </span>
            <div className={`save-status-absolute ${saveStatus ? 'visible' : ''}`}>
              <span className="save-status">
                {saveStatus}
              </span>
            </div>
          </div>
          <div className="toolbar-spacer"></div>
          <div className="toolbar-group">
            <button
              onClick={() => editor.chain().focus().toggleBold().run()}
              className={editor.isActive('bold') ? 'is-active' : ''}
              title="Bold (Ctrl+B)"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                <path d="M4 2.5a.5.5 0 0 1 .5-.5h4.5a3.5 3.5 0 0 1 2.5 6 3.5 3.5 0 0 1 2.5 6H4.5a.5.5 0 0 1-.5-.5v-11ZM5 3v2.5h3.5a1.5 1.5 0 1 0 0-3H5Zm0 5v3h4.5a2 2 0 1 0 0-4H5Z"/>
              </svg>
            </button>
            <button
              onClick={() => editor.chain().focus().toggleItalic().run()}
              className={editor.isActive('italic') ? 'is-active' : ''}
              title="Italic (Ctrl+I)"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                <path d="M5.5 2.5a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 0 1H7.5l-2 10H10a.5.5 0 0 1 0 1H5a.5.5 0 0 1 0-1h2.5l2-10H5.5a.5.5 0 0 1-.5-.5Z"/>
              </svg>
            </button>
            <button
              onClick={() => editor.chain().focus().toggleStrike().run()}
              className={editor.isActive('strike') ? 'is-active' : ''}
              title="Strikethrough"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                <path d="M2 8a.5.5 0 0 1 .5-.5h11a.5.5 0 0 1 0 1h-11A.5.5 0 0 1 2 8Zm2-3.5a.5.5 0 0 1 .5-.5h7a.5.5 0 0 1 0 1h-7a.5.5 0 0 1-.5-.5Zm0 7a.5.5 0 0 1 .5-.5h7a.5.5 0 0 1 0 1h-7a.5.5 0 0 1-.5-.5Z"/>
              </svg>
            </button>
          </div>
          <div className="toolbar-divider"></div>
          <div className="toolbar-group">
            <button
              onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
              className={editor.isActive('heading', { level: 1 }) ? 'is-active' : ''}
              title="Heading 1"
            >
              H1
            </button>
            <button
              onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
              className={editor.isActive('heading', { level: 2 }) ? 'is-active' : ''}
              title="Heading 2"
            >
              H2
            </button>
            <button
              onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
              className={editor.isActive('heading', { level: 3 }) ? 'is-active' : ''}
              title="Heading 3"
            >
              H3
            </button>
          </div>
          <div className="toolbar-divider"></div>
          <div className="toolbar-group">
            <button
              onClick={() => editor.chain().focus().toggleBulletList().run()}
              className={editor.isActive('bulletList') ? 'is-active' : ''}
              title="Bullet List"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                <path d="M2 4a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm3-1.5a.5.5 0 0 1 .5-.5h9a.5.5 0 0 1 0 1h-9a.5.5 0 0 1-.5-.5ZM2 8a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm3-1.5a.5.5 0 0 1 .5-.5h9a.5.5 0 0 1 0 1h-9a.5.5 0 0 1-.5-.5ZM2 12a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm3-1.5a.5.5 0 0 1 .5-.5h9a.5.5 0 0 1 0 1h-9a.5.5 0 0 1-.5-.5Z"/>
              </svg>
            </button>
            <button
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
              className={editor.isActive('orderedList') ? 'is-active' : ''}
              title="Numbered List"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                <path d="M2.5 2a.5.5 0 0 0 0 1h.5a.5.5 0 0 0 0-1h-.5Zm2 0a.5.5 0 0 0-.5.5v3a.5.5 0 0 0 1 0V3.707l.646.647a.5.5 0 0 0 .708-.708l-1.5-1.5a.5.5 0 0 0-.708 0l-1.5 1.5a.5.5 0 1 0 .708.708L4.5 3.707V5.5a.5.5 0 0 0 1 0v-3a.5.5 0 0 0-.5-.5Zm-2 4a.5.5 0 0 0 0 1h.5a.5.5 0 0 0 0-1h-.5Zm2 0a.5.5 0 0 0-.5.5v3a.5.5 0 0 0 1 0V7.707l.646.647a.5.5 0 0 0 .708-.708l-1.5-1.5a.5.5 0 0 0-.708 0l-1.5 1.5a.5.5 0 0 0 .708.708L4.5 7.707V9.5a.5.5 0 0 0 1 0v-3a.5.5 0 0 0-.5-.5Zm-2 4a.5.5 0 0 0 0 1h.5a.5.5 0 0 0 0-1h-.5Zm2 0a.5.5 0 0 0-.5.5v3a.5.5 0 0 0 1 0v-1.293l.646.647a.5.5 0 0 0 .708-.708l-1.5-1.5a.5.5 0 0 0-.708 0l-1.5 1.5a.5.5 0 0 0 .708.708L4.5 12.207V13.5a.5.5 0 0 0 1 0v-3a.5.5 0 0 0-.5-.5Z"/>
              </svg>
            </button>
          </div>
          <div className="toolbar-divider"></div>
          <div className="toolbar-group">
            <button
              onClick={() => editor.chain().focus().toggleCodeBlock().run()}
              className={editor.isActive('codeBlock') ? 'is-active' : ''}
              title="Code Block"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                <path d="M4.708 5.578L2.061 8.224l2.647 2.646a.5.5 0 0 1-.708.708l-3-3a.5.5 0 0 1 0-.708l3-3a.5.5 0 1 1 .708.708Zm7-.708L8.708 2.224a.5.5 0 0 0-.708.708l2.647 2.646-2.647 2.646a.5.5 0 0 0 .708.708l3-3a.5.5 0 0 0 0-.708l-3-3Z"/>
              </svg>
            </button>
          </div>
          <div className="toolbar-spacer"></div>
          <div className="toolbar-group">
            <button
              onClick={() => saveContent(true)}
              title="Save (Ctrl+S)"
              className="save-button"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                <path d="M2 1a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V2a1 1 0 0 0-1-1H9.5a1 1 0 0 0-1 1v7H7a.5.5 0 0 0 0 1h2.5a.5.5 0 0 0 .5-.5V2H14v12H2V2h2.5v4.5a.5.5 0 0 0 1 0V2H9v6.5a.5.5 0 0 0 .5.5H12v-1a.5.5 0 0 0-1 0v1H9.5a.5.5 0 0 0-.5-.5V2H3v11h10v-1a.5.5 0 0 0 1 0v1a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1Z"/>
              </svg>
              Save
            </button>
          </div>
        </div>
        <div className="editor-content">
          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  )
}

export default App
