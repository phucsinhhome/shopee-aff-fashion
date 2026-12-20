' Runs scheduler/run.sh in Git Bash with no console window and waits for it.
' Usage (from Task Scheduler): wscript.exe hidden.vbs <args for run.sh...>
Dim sh, fso, root, args, i, bash
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName))
bash = sh.ExpandEnvironmentStrings("%ProgramFiles%") & "\Git\bin\bash.exe"
args = ""
For i = 0 To WScript.Arguments.Count - 1
  args = args & " " & WScript.Arguments(i)
Next
sh.CurrentDirectory = root
WScript.Quit sh.Run("""" & bash & """ -l scheduler/run.sh" & args, 0, True)
