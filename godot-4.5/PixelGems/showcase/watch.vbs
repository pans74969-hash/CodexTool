Set ws = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
folder = fs.GetParentFolderName(WScript.ScriptFullName)
WScript.Quit ws.Run("powershell.exe -ExecutionPolicy RemoteSigned -NoProfile -NonInteractive -WindowStyle Hidden -File """ & folder & "\watch.ps1""",0,True)
