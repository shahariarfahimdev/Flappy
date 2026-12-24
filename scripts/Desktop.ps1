param([Parameter(Mandatory=$true)][ValidateSet('Up','Down','Mute','Lock','Check')][string]$Action)
$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @'
using System.Runtime.InteropServices;
public static class FlappyDesktop {
 [DllImport("user32.dll")] public static extern bool LockWorkStation();
 [DllImport("user32.dll")] public static extern void keybd_event(byte key, byte scan, uint flags, System.UIntPtr extra);
}
'@
if($Action -eq 'Check'){exit 0}
if($Action -eq 'Lock'){
 if(![FlappyDesktop]::LockWorkStation()){exit 1}
 exit 0
}
$key=@{Up=175;Down=174;Mute=173}[$Action]
[FlappyDesktop]::keybd_event($key,0,0,[UIntPtr]::Zero)
[FlappyDesktop]::keybd_event($key,0,2,[UIntPtr]::Zero)
