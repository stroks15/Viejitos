import React, {useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Alert, AppState, BackHandler, DeviceEventEmitter, Dimensions, Image, Linking, Modal, PermissionsAndroid, NativeModules, Platform, ScrollView, Share, StatusBar, StyleSheet, Switch, Text, TextInput, TouchableOpacity, Vibration, View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Tts from 'react-native-tts';
import HoldToOpenSettings from './src/components/HoldToOpenSettings';
import SoftAppCard from './src/components/SoftAppCard';
import QuickControls from './src/screens/QuickControls';
import UnifiedInbox from './src/screens/UnifiedInbox';
import PhoneDialer,{type CallLogEntry} from './src/screens/PhoneDialer';
import FullContacts from './src/screens/FullContacts';
import EmergencyContacts,{type EmergencyAction,type EmergencyShortcut} from './src/screens/EmergencyContacts';
import MedicineReminders,{type Reminder} from './src/screens/MedicineReminders';
import PhotoGallery from './src/screens/PhotoGallery';
import ShoppingList from './src/screens/ShoppingList';
import FerIcon,{ICON_NAMES,ICON_LABELS,type FerIconName} from './src/components/FerIcon';
import Alarms,{type AlarmItem,nextAlarmTime,formatAlarmTime} from './src/screens/Alarms';
import PagedScreen from './src/components/PagedScreen';
import TalkToFerOs from './src/screens/TalkToFerOs';
import {normalize as normalizeVoice,type VoiceIntent} from './src/voice/ferosVoice';
import type {SmsMessage} from './src/types/family';

type Video={videoId:string;title:string;publishedAt:string;thumbnail:string};
type Feed={channelTitle:string;videos:Video[]};
type PhoneContact={id:string;name:string;photoUri?:string;phoneNumbers:string[]};
const ContactsNative=NativeModules.ContactsModule as {getContacts:()=>Promise<PhoneContact[]>;pickContact?:()=>Promise<PhoneContact|null>;addContact?:()=>Promise<boolean>;addContactWithNumber?:(number:string)=>Promise<boolean>;openContact?:(id:string)=>Promise<boolean>} | undefined;
type AppInfo={label:string;packageName:string;icon?:string};
type WaNote={key:string;packageName:string;appName?:string;sender:string;text:string;time:number};
type MissedCall={number:string;name:string;count:number;timestamp:number};
type Insets={top:number;bottom:number;left:number;right:number};
const Launcher=NativeModules.LauncherModule as {
 getInstalledApps:()=>Promise<AppInfo[]>;openApp:(pkg:string)=>Promise<boolean>;openCategory:(c:string)=>Promise<boolean>;
 callNumber:(n:string)=>Promise<string>;isFlashAvailable:()=>Promise<boolean>;isTorchOn:()=>Promise<boolean>;setTorch:(on:boolean)=>Promise<boolean>;
 isNotificationAccessGranted:()=>Promise<boolean>;openNotificationAccessSettings:()=>Promise<boolean>;openAppSettings:()=>Promise<boolean>;
 getStoredNotifications:()=>Promise<WaNote[]>;clearStoredNotifications:()=>Promise<boolean>;getInsets:()=>Promise<Insets>;speakSpanish?:(text:string)=>Promise<boolean>;
 isDefaultDialer?:()=>Promise<boolean>;requestDefaultDialerRole?:()=>Promise<boolean>;setCallVoiceEnabled?:(enabled:boolean)=>Promise<boolean>;getMusicVolume?:()=>Promise<{current:number;max:number;low:boolean}>;setMusicVolumeMax?:()=>Promise<boolean>;getDeviceStatus?:()=>Promise<{battery:number;wifi:boolean;mobile:boolean}>;openSystemPanel?:(panel:string)=>Promise<boolean>;speakAndOpenApp?:(label:string,pkg:string)=>Promise<boolean>;getStoredSmsMessages?:()=>Promise<SmsMessage[]>;getMissedCalls?:()=>Promise<MissedCall[]>;getCallLog?:(limit:number)=>Promise<CallLogEntry[]>;openSystemDialer?:()=>Promise<boolean>;openSystemDialerWithNumber?:(n:string)=>Promise<boolean>;takePendingDialNumber?:()=>Promise<string>;setRingtoneProtection?:(enabled:boolean)=>Promise<boolean>;saveContactRelationship?:(number:string,relationship:string)=>Promise<boolean>;setAutoSpeakerEnabled?:(enabled:boolean)=>Promise<boolean>;requestExactAlarmPermission?:()=>Promise<boolean>;requestFullScreenAlarmPermission?:()=>Promise<boolean>;scheduleMedicineAlarm?:(id:string,name:string,dose:string,at:number,photo:string|undefined,daysJson:string,kind:string)=>Promise<boolean>;cancelMedicineAlarm?:(id:string)=>Promise<boolean>;scheduleAlarm?:(id:string,name:string,at:number,hour:number,minute:number,daysJson:string)=>Promise<boolean>;cancelAlarm?:(id:string)=>Promise<boolean>;setHighBrightness?:(enabled:boolean)=>Promise<boolean>;getMedicineHistory?:()=>Promise<{id:string;reminderId:string;name:string;dose:string;at:number}[]>;getGalleryImages?:(limit:number)=>Promise<{id:string;uri:string;name:string}[]>;startSpeechRecognition?:()=>Promise<string>;captureMedicinePhoto?:()=>Promise<string>;
} | undefined;
const DEBOUNCE_MS=400;
const WHATSAPP_PKGS=['com.whatsapp','com.whatsapp.w4b'];
const ASSIGNABLE=['MENSAJES','RADIO','YOUTUBE','CALCULADORA','CÁMARA'];
const APP_DEFAULTS:Record<string,{packages?:string[];category?:string;url?:string}>={
 'LLAMAR':{category:'DIALER'},
 'MENSAJES':{packages:['com.google.android.apps.messaging','com.samsung.android.messaging','com.android.mms','com.miui.mms'],category:'MESSAGING'},
 'RADIO':{packages:['com.sec.android.app.fm','com.android.fmradio','com.miui.fm','com.motorola.fmplayer']},
 'YOUTUBE':{packages:['com.google.android.youtube'],url:'https://www.youtube.com'},
 'CALCULADORA':{packages:['com.google.android.calculator','com.sec.android.app.popupcalculator','com.android.calculator2','com.miui.calculator'],category:'CALCULATOR'},
 'CÁMARA':{category:'CAMERA'},
};
const MAX_CHANNELS=3;
const QUICK_LINKS=4;
const VIDEOS_PER_CHANNEL=3;
const DEFAULT_YOUTUBE_ENDPOINT='https://yxjyqpnvgtkdaaukackt.supabase.co/functions/v1/youtube-feed';
const DEFAULT_SUPABASE_ANON='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl4anlxcG52Z3RrZGFhdWthY2t0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI1NTQ0NjYsImV4cCI6MjEwODEzMDQ2Nn0.dezLOZfa9BDrWjf6WOuH_4FtZB0MpL_Ulm3NRD8XJQQ';
const EMPTY_CHANNELS=Array.from({length:MAX_CHANNELS},()=> '');
const APPS=[['LLAMAR','☎'],['CONTACTOS','●'],['WHATSAPP','◉'],['MENSAJES','✉'],['CÁMARA','▣'],['GALERÍA','✿'],['RADIO','♫'],['YOUTUBE','▶'],['CALCULADORA','▦'],['MEDICINAS','💊'],['COMPRAS','🛒'],['ALARMAS','🔔'],['LINTERNA','☼'],['AYUDA','?']];
const say=(s:string)=>{const fallback=()=>{Tts.getInitStatus().then(()=>{Tts.setDefaultLanguage('es-MX').catch(()=>{});Tts.speak(s);}).catch(()=>{});};if(Platform.OS==='android'&&Launcher?.speakSpanish){Launcher.speakSpanish(s).then(ok=>{if(!ok)fallback();}).catch(fallback);return;}fallback();};

export default function App(){
 const [page,setPage]=useState(0),[channels,setChannels]=useState(EMPTY_CHANNELS),[feeds,setFeeds]=useState<Record<number,Feed>>({});
 const [endpoint,setEndpoint]=useState(DEFAULT_YOUTUBE_ENDPOINT),[anon,setAnon]=useState(DEFAULT_SUPABASE_ANON),[busy,setBusy]=useState(false),[feedErrors,setFeedErrors]=useState<Record<number,string>>({}),[edit,setEdit]=useState<number|null>(null),[draft,setDraft]=useState('');
 const [font,setFont]=useState(24),[contrast,setContrast]=useState(false),[voice,setVoice]=useState(true),[time,setTime]=useState(new Date());
 const [quickLinks,setQuickLinks]=useState(['','','','']);
 const [consultName,setConsultName]=useState(''),[consultPhone,setConsultPhone]=useState(''),[consultUrl,setConsultUrl]=useState('');
 const [visibleApps,setVisibleApps]=useState(APPS.map(a=>a[0]));
 const [extraHomeApps,setExtraHomeApps]=useState<string[]>([]),[homeOrder,setHomeOrder]=useState(APPS.map(a=>a[0])),[homePicker,setHomePicker]=useState(false),[channelSearch,setChannelSearch]=useState('');
 const [settingsLoaded,setSettingsLoaded]=useState(false);
 const [contacts,setContacts]=useState<PhoneContact[]>([]),[contactsLoading,setContactsLoading]=useState(false),[contactsError,setContactsError]=useState('');
 const contactsCacheAt=useRef(0),contactsLoadingRef=useRef(false),contactsRef=useRef<PhoneContact[]>([]);contactsRef.current=contacts;
 const [emergencySlots,setEmergencySlots]=useState<(EmergencyShortcut|null)[]>(Array(20).fill(null));
 const [apps,setApps]=useState<AppInfo[]>([]),[appMap,setAppMap]=useState<Record<string,string>>({}),[pickFor,setPickFor]=useState<string|null>(null),[appSearch,setAppSearch]=useState('');
 const [torchOn,setTorchOn]=useState(false),[notifAccess,setNotifAccess]=useState(false),[notes,setNotes]=useState<WaNote[]>([]),[insets,setInsets]=useState<Insets>({top:0,bottom:0,left:0,right:0});
 const lastTap=useRef(0),lastTapKey=useRef(''),pageRef=useRef(0);pageRef.current=page;
 const firstLaunchPermissionFlow=useRef(false);
 const [selectedItem,setSelectedItem]=useState<string|null>(null);
 const [dialerRole,setDialerRole]=useState(false),[metroEditing,setMetroEditing]=useState(false),[metroSelected,setMetroSelected]=useState<string|null>(null);
 const [singleTap,setSingleTap]=useState(false),[volumeLow,setVolumeLow]=useState(false);
 const [deviceStatus,setDeviceStatus]=useState({battery:0,wifi:false,mobile:false});
 const [appAliases,setAppAliases]=useState<Record<string,string>>({}),[appColors,setAppColors]=useState<Record<string,string>>({}),[iconOverrides,setIconOverrides]=useState<Record<string,FerIconName>>({});
 const [allAppsVisible,setAllAppsVisible]=useState(false),[editHome,setEditHome]=useState(false),[aliasPackage,setAliasPackage]=useState<string|null>(null),[aliasDraft,setAliasDraft]=useState(''),[smsMessages,setSmsMessages]=useState<SmsMessage[]>([]),[smsPermission,setSmsPermission]=useState(false);
 const [quickPanelVisible,setQuickPanelVisible]=useState(false),[missedCalls,setMissedCalls]=useState<MissedCall[]>([]),[callLogPermission,setCallLogPermission]=useState(false);
 const [tileSizes,setTileSizes]=useState<Record<string,'small'|'medium'|'wide'>>({}),[importJson,setImportJson]=useState(''),[importVisible,setImportVisible]=useState(false);
 const [detailContact,setDetailContact]=useState<PhoneContact|null>(null),[contactRelationships,setContactRelationships]=useState<Record<string,string>>({}),[relationshipDraft,setRelationshipDraft]=useState(''),[ringtoneProtection,setRingtoneProtection]=useState(false),[autoSpeaker,setAutoSpeaker]=useState(false);
 const [activeFeature,setActiveFeature]=useState<'medicine'|'gallery'|'gallery-pick'|'shopping'|'alarms'|'help'|null>(null),[medicinePhotoDraft,setMedicinePhotoDraft]=useState('');
 const [highBrightness,setHighBrightness]=useState(false),[notifOpen,setNotifOpen]=useState(false),[homeScrollY,setHomeScrollY]=useState(0);
 const [stripAlarms,setStripAlarms]=useState<AlarmItem[]>([]),[stripMedicines,setStripMedicines]=useState<Reminder[]>([]);
 const [talkVisible,setTalkVisible]=useState(false);
 const scroll=useRef<ScrollView>(null),width=Dimensions.get('window').width-insets.left-insets.right;
 useEffect(()=>{const t=setInterval(()=>setTime(new Date()),1000);return()=>clearInterval(t);},[]);
 useEffect(()=>{const safeParse=(raw:string|null|undefined)=>{try{return raw?JSON.parse(raw):undefined;}catch{return undefined;}};const safeObj=(raw:string|null|undefined)=>{const v=safeParse(raw);return v&&typeof v==='object'&&!Array.isArray(v)?v:undefined;};const safeArr=(raw:string|null|undefined)=>{const v=safeParse(raw);return Array.isArray(v)?v:undefined;};AsyncStorage.multiGet(['yt.channels','yt.endpoint','yt.anon','font','contrast','voice','quickLinks','consultName','consultPhone','consultUrl','visibleApps','appMap','extraHomeApps','homeOrder','emergencySlots','tileSizes','singleTap','appAliases','appColors','contactRelationships','ringtoneProtection','autoSpeaker','iconOverrides','highBrightness']).then(rows=>{const v=Object.fromEntries(rows);{const saved=safeArr(v['yt.channels']);if(saved)setChannels(Array.from({length:MAX_CHANNELS},(_,i)=>typeof saved[i]==='string'?saved[i]:''));}if(v['yt.endpoint'])setEndpoint(v['yt.endpoint']!);if(v['yt.anon'])setAnon(v['yt.anon']!);if(v.font){const f=Number(v.font);if(Number.isFinite(f))setFont(Math.max(24,Math.min(48,f)));}if(v.contrast)setContrast(v.contrast==='true');if(v.voice)setVoice(v.voice==='true');{const links=safeArr(v.quickLinks);if(links)setQuickLinks(Array.from({length:QUICK_LINKS},(_,i)=>typeof links[i]==='string'?links[i]:''));}if(v.consultName!==null)setConsultName(v.consultName||'');if(v.consultPhone!==null)setConsultPhone(v.consultPhone||'');if(v.consultUrl!==null)setConsultUrl(v.consultUrl||'');{const saved=safeArr(v.visibleApps);if(saved)setVisibleApps(APPS.map(a=>a[0]).filter(name=>saved.includes(name)));}{const m=safeObj(v.appMap);if(m)setAppMap(m);}{const a=safeArr(v.extraHomeApps);if(a)setExtraHomeApps(a.filter((x:any)=>typeof x==='string'));}{const order=safeArr(v.homeOrder);if(order)setHomeOrder([...order.filter((n:any)=>typeof n==='string'&&APPS.some(a=>a[0]===n)),...APPS.map(a=>a[0]).filter(name=>!order.includes(name))]);}{const saved=safeArr(v.emergencySlots);if(saved)setEmergencySlots(Array.from({length:20},(_,i)=>{const sl=saved[i];return sl&&typeof sl==='object'&&sl.contact&&typeof sl.contact.name==='string'&&Array.isArray(sl.contact.phoneNumbers)&&['call','wa-call','sms','wa-message'].includes(sl.action)?sl:null;}));}{const m=safeObj(v.tileSizes);if(m)setTileSizes(m);}if(v.singleTap)setSingleTap(v.singleTap==='true');{const m=safeObj(v.appAliases);if(m)setAppAliases(m);}{const m=safeObj(v.appColors);if(m)setAppColors(m);}{const m=safeObj(v.contactRelationships);if(m)setContactRelationships(m);}if(v.ringtoneProtection)setRingtoneProtection(v.ringtoneProtection==='true');if(v.autoSpeaker)setAutoSpeaker(v.autoSpeaker==='true');{const m=safeObj(v.iconOverrides);if(m)setIconOverrides(Object.fromEntries(Object.entries(m).filter(([,x])=>typeof x==='string'&&(ICON_NAMES as string[]).includes(x))) as Record<string,FerIconName>);}if(v.highBrightness)setHighBrightness(v.highBrightness==='true');setSettingsLoaded(true);}).catch(()=>setSettingsLoaded(true));},[]);
 useEffect(()=>{if(!settingsLoaded||Platform.OS!=='android'||firstLaunchPermissionFlow.current)return;firstLaunchPermissionFlow.current=true;(async()=>{try{const key='feros.firstPermissions.v1';if(await AsyncStorage.getItem(key)==='done')return;const permissions:any[]=[PermissionsAndroid.PERMISSIONS.READ_CONTACTS,PermissionsAndroid.PERMISSIONS.CALL_PHONE,PermissionsAndroid.PERMISSIONS.READ_CALL_LOG,PermissionsAndroid.PERMISSIONS.RECEIVE_SMS,PermissionsAndroid.PERMISSIONS.READ_SMS];if(Platform.Version>=33){permissions.push('android.permission.POST_NOTIFICATIONS' as any,'android.permission.READ_MEDIA_IMAGES' as any);}else{permissions.push(PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE);}await PermissionsAndroid.requestMultiple(permissions);await AsyncStorage.setItem(key,'done');try{const isDialer=await Launcher?.isDefaultDialer?.();if(isDialer===false&&Launcher?.requestDefaultDialerRole){await Launcher.requestDefaultDialerRole();}}catch{}try{const access=await Launcher?.isNotificationAccessGranted?.();if(access===false){Alert.alert('Activar notificaciones','Para mostrar avisos importantes de WhatsApp, mensajes y otras aplicaciones, permite el acceso de notificaciones de FerOs abues.',[{text:'Ahora no',style:'cancel'},{text:'Autorizar',onPress:()=>{void Launcher?.openNotificationAccessSettings?.().catch(()=>{});}}]);}}catch{}}catch{}})();},[settingsLoaded]);
 useEffect(()=>{if(!settingsLoaded)return;AsyncStorage.multiSet([['yt.channels',JSON.stringify(channels)],['yt.endpoint',endpoint],['yt.anon',anon],['font',String(font)],['contrast',String(contrast)],['voice',String(voice)],['quickLinks',JSON.stringify(quickLinks)],['consultName',consultName],['consultPhone',consultPhone],['consultUrl',consultUrl],['visibleApps',JSON.stringify(visibleApps)],['appMap',JSON.stringify(appMap)],['extraHomeApps',JSON.stringify(extraHomeApps)],['homeOrder',JSON.stringify(homeOrder)],['emergencySlots',JSON.stringify(emergencySlots)],['tileSizes',JSON.stringify(tileSizes)],['singleTap',String(singleTap)],['appAliases',JSON.stringify(appAliases)],['appColors',JSON.stringify(appColors)],['contactRelationships',JSON.stringify(contactRelationships)],['ringtoneProtection',String(ringtoneProtection)],['autoSpeaker',String(autoSpeaker)],['iconOverrides',JSON.stringify(iconOverrides)],['highBrightness',String(highBrightness)]]).catch(()=>{});},[settingsLoaded,channels,endpoint,anon,font,contrast,voice,quickLinks,consultName,consultPhone,consultUrl,visibleApps,appMap,extraHomeApps,homeOrder,emergencySlots,tileSizes,singleTap,appAliases,appColors,contactRelationships,ringtoneProtection,autoSpeaker,iconOverrides,highBrightness]);
 useEffect(()=>{Launcher?.setCallVoiceEnabled?.(voice).catch(()=>{});},[voice]);
 useEffect(()=>{if(settingsLoaded)Launcher?.setHighBrightness?.(highBrightness).catch(()=>{});},[settingsLoaded,highBrightness]);
 useEffect(()=>{const handle=()=>{if(pageRef.current)go(0);return true;};const sub=BackHandler.addEventListener('hardwareBackPress',handle);const ev=DeviceEventEmitter.addListener('LauncherBack',handle);return()=>{sub.remove();ev.remove();};},[]);
 const go=(n:number)=>{const p=Math.max(0,Math.min(5,n));setSelectedItem(null);setPage(p);scroll.current?.scrollTo({x:p*width,animated:true});};
 const widthRef=useRef(width);widthRef.current=width;
 const goEmergency=()=>{setContactsTab('emergency');go(1);};
 // Desplazamiento entre menus: paginado horizontal nativo del ScrollView
 // principal (deslizar a la izquierda avanza, a la derecha regresa). El
 // gesto anterior con PanResponder competia con los ScrollView verticales
 // internos y el desplazamiento no llegaba a cambiar de menu.
 const PAGE_NAMES=['Inicio','Contactos','Notificaciones','Videos','Ajustes','WhatsApp'];
 useEffect(()=>{scroll.current?.scrollTo({x:pageRef.current*width,animated:false});},[width]);
 const voiceRef=useRef(true);voiceRef.current=voice;
 // Contactos sin trabarse: la agenda se guarda en caché (sin fotos) y se
 // muestra de inmediato al abrir. La lectura nativa solo se repite si la
 // caché venció (24 h), si la persona toca Actualizar o tras agregar un
 // contacto. Antes se releía toda la agenda en cada apertura y la lista
 // completa se dibujaba de golpe, lo que trababa la app hasta forzar cierre.
 const CONTACTS_CACHE_KEY='feros.contactsCache.v1';
 const CONTACTS_CACHE_TTL=24*60*60*1000;
 useEffect(()=>{(async()=>{try{const raw=await AsyncStorage.getItem(CONTACTS_CACHE_KEY);if(!raw)return;const v=JSON.parse(raw);if(v&&typeof v.at==='number'&&Array.isArray(v.contacts)){const list=v.contacts.filter((c:any)=>c&&typeof c.id==='string'&&typeof c.name==='string'&&Array.isArray(c.phoneNumbers)).map((c:any)=>({id:c.id,name:c.name,phoneNumbers:c.phoneNumbers.filter((n:any)=>typeof n==='string')}));if(list.length){contactsCacheAt.current=v.at;setContacts(list);}}}catch{}})();},[]);
 const loadContacts=async(force=false)=>{
  if(contactsLoadingRef.current)return;
  if(!force&&contactsRef.current.length>0&&Date.now()-contactsCacheAt.current<CONTACTS_CACHE_TTL)return;
  if(Platform.OS!=='android'){if(contactsRef.current.length===0)setContactsError('La agenda nativa solo está disponible en Android.');return;}
  if(!ContactsNative){if(contactsRef.current.length===0)setContactsError('El lector de contactos no está incluido en esta compilación.');return;}
  contactsLoadingRef.current=true;
  if(contactsRef.current.length===0)setContactsLoading(true);
  try{
   let granted=await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_CONTACTS);
   if(!granted&&(force||contactsRef.current.length===0))granted=(await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.READ_CONTACTS,{title:'Permitir acceso a contactos',message:'FerOs abues necesita permiso para mostrar los nombres y teléfonos de tu agenda. Los datos permanecen en este teléfono.',buttonPositive:'Permitir',buttonNegative:'Ahora no'}))===PermissionsAndroid.RESULTS.GRANTED;
   if(!granted){if(contactsRef.current.length===0)setContactsError('Permiso no concedido. Pulsa “Dar permiso” para volver a solicitarlo desde Android.');return;}
   const list=await ContactsNative.getContacts();
   const light=list.map(c=>({id:c.id,name:c.name,phoneNumbers:c.phoneNumbers||[]}));
   setContacts(light);setContactsError('');
   contactsCacheAt.current=Date.now();
   AsyncStorage.setItem(CONTACTS_CACHE_KEY,JSON.stringify({at:contactsCacheAt.current,contacts:light})).catch(()=>{});
   if(force&&voice)say(`Agenda actualizada: ${light.length} contactos`);
  }catch(error){if(contactsRef.current.length===0)setContactsError(error instanceof Error?error.message:'No se pudieron cargar los contactos.');}
  finally{contactsLoadingRef.current=false;setContactsLoading(false);}
 };
 const ensureContacts=()=>{void loadContacts(false);};
 useEffect(()=>{if(page===1)ensureContacts();},[page]);
 const [contactsTab,setContactsTab]=useState<'all'|'emergency'>('all');
 const [callLog,setCallLog]=useState<CallLogEntry[]>([]),[callLogLoading,setCallLogLoading]=useState(false),[phoneVisible,setPhoneVisible]=useState(false),[dialerInitialNumber,setDialerInitialNumber]=useState('');
 const loadCallLog=async()=>{
  if(Platform.OS!=='android'||!Launcher)return;
  setCallLogLoading(true);
  try{
   let granted=await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_CALL_LOG);
   if(!granted)granted=(await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.READ_CALL_LOG,{title:'Permitir historial de llamadas',message:'FerOs necesita permiso para mostrar las llamadas recientes con nombre, fecha y duración.',buttonPositive:'Permitir',buttonNegative:'Ahora no'}))===PermissionsAndroid.RESULTS.GRANTED;
   setCallLogPermission(granted);
   if(!granted){setCallLog([]);return;}
   setCallLog(await Launcher.getCallLog?.(100)||[]);
  }catch{setCallLog([]);}
  finally{setCallLogLoading(false);}
 };
 const openSystemDialer=async()=>{
  try{const ok=await Launcher?.openSystemDialer?.();if(ok)return;}catch{}
  Alert.alert('Teléfono del sistema','No se encontró otra aplicación de teléfono en este teléfono. Usa el teclado de FerOs para llamar.');
 };
 const addToEmergency=(contact:PhoneContact)=>{
  const digits=(n:string)=>n.replace(/\D/g,'').replace(/^00/,'');
  const dup=emergencySlots.findIndex(s=>s&&(s.contact.id===contact.id||(!!digits(s.contact.phoneNumbers[0]||'')&&digits(s.contact.phoneNumbers[0]||'')===digits(contact.phoneNumbers[0]||''))));
  if(dup>=0){Alert.alert('Ya está en emergencia',contact.name+' ya está en el espacio '+(dup+1)+' de emergencia. Puedes cambiar qué hace al tocar su foto desde la pestaña EMERGENCIA, en Editar.');return;}
  const free=emergencySlots.findIndex(s=>s===null);
  if(free<0){Alert.alert('Sin espacio libre','Los 20 espacios de emergencia ya están ocupados. Quita uno para agregar a '+contact.name+'.');return;}
  setEmergencySlots(old=>old.map((s,i)=>i===free?{contact,action:'call'}:s));
  Alert.alert('Agregado a emergencia',contact.name+' quedó en el espacio '+(free+1)+' con llamada telefónica. Puedes cambiar qué hace al tocar su foto desde la pestaña EMERGENCIA, en Editar.');
 };
 const addNewContact=async(number?:string)=>{
  try{
   const ok=number&&ContactsNative?.addContactWithNumber?await ContactsNative.addContactWithNumber(number):await ContactsNative?.addContact?.();
   if(ok===false){Alert.alert('Agregar contacto','No se pudo abrir el formulario de contactos del sistema.');return;}
   setTimeout(()=>{void loadContacts(true);},2500);
  }catch{Alert.alert('Agregar contacto','No se pudo abrir el formulario de contactos del sistema.');}
 };
 const openContactDetail=async(id:string)=>{
  try{
   const ok=await ContactsNative?.openContact?.(id);
   if(ok===false)Alert.alert('Agenda','No se pudo abrir la ficha del contacto en la agenda del sistema.');
  }catch{Alert.alert('Agenda','No se pudo abrir la ficha del contacto.');}
 };
 const SETTINGS_KEYS=['yt.channels','yt.endpoint','yt.anon','font','contrast','voice','quickLinks','consultName','consultPhone','consultUrl','visibleApps','appMap','extraHomeApps','homeOrder','emergencySlots','tileSizes','singleTap','appAliases','appColors','contactRelationships','ringtoneProtection','autoSpeaker','iconOverrides','highBrightness'];
 const resetSettings=()=>{
  Alert.alert('Restablecer ajustes','Se borrarán todos los ajustes guardados (canales, enlaces, contactos de emergencia, aplicaciones de Inicio y personalización) y volverán los valores de fábrica. Los contactos de tu agenda no se borran.',[
   {text:'CANCELAR',style:'cancel'},
   {text:'RESTABLECER',style:'destructive',onPress:async()=>{
    try{await AsyncStorage.multiRemove(SETTINGS_KEYS);}catch{}
    setChannels(EMPTY_CHANNELS);setEndpoint(DEFAULT_YOUTUBE_ENDPOINT);setAnon(DEFAULT_SUPABASE_ANON);setFont(24);setContrast(false);setVoice(true);setQuickLinks(['','','','']);setConsultName('');setConsultPhone('');setConsultUrl('');setVisibleApps(APPS.map(a=>a[0]));setAppMap({});setExtraHomeApps([]);setHomeOrder(APPS.map(a=>a[0]));setEmergencySlots(Array(20).fill(null));setTileSizes({});setSingleTap(false);setAppAliases({});setAppColors({});setContactRelationships({});setRingtoneProtection(false);setAutoSpeaker(false);setIconOverrides({});setHighBrightness(false);
    Alert.alert('Ajustes restablecidos','FerOs volvió a los valores de fábrica.');
   }}
  ]);
 };
 const importBackup=()=>{
  let v:any;
  try{v=JSON.parse(importJson);}catch{Alert.alert('Respaldo no válido','El archivo no es un JSON válido. Revisa el contenido y vuelve a intentarlo.');return;}
  if(!v||typeof v!=='object'||Array.isArray(v)||v.version!==1){Alert.alert('Respaldo no válido','Este archivo no es un respaldo de FerOs válido (falta la versión 1). No se cambió nada.');return;}
  const badKeys:string[]=[];
  let discarded=0;
  const isObj=(x:any)=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const strArr=(key:string,length:number):string[]|undefined=>{
   if(v[key]===undefined)return undefined;
   if(!Array.isArray(v[key])){badKeys.push(key);return undefined;}
   return Array.from({length},(_,i)=>{const x=v[key][i];if(x===undefined||x===null)return '';if(typeof x!=='string'){discarded++;return '';}return x;});
  };
  const nameArr=(key:string):string[]|undefined=>{
   if(v[key]===undefined)return undefined;
   if(!Array.isArray(v[key])){badKeys.push(key);return undefined;}
   const out:string[]=[];v[key].forEach((x:any)=>{if(typeof x==='string')out.push(x);else discarded++;});return out;
  };
  const objMap=(key:string):Record<string,string>|undefined=>{
   if(v[key]===undefined)return undefined;
   if(!isObj(v[key])){badKeys.push(key);return undefined;}
   const out:Record<string,string>={};Object.entries(v[key]).forEach(([k,x])=>{if(typeof x==='string')out[k]=x;else discarded++;});return out;
  };
  ['endpoint','anon','consultName','consultPhone','consultUrl'].forEach(k=>{if(v[k]!==undefined&&typeof v[k]!=='string')badKeys.push(k);});
  ['contrast','voice','singleTap','highBrightness','ringtoneProtection','autoSpeaker'].forEach(k=>{if(v[k]!==undefined&&typeof v[k]!=='boolean')badKeys.push(k);});
  if(v.font!==undefined&&(typeof v.font!=='number'||!Number.isFinite(v.font)))badKeys.push('font');
  const channels=strArr('channels',MAX_CHANNELS);
  const quickLinks=strArr('quickLinks',QUICK_LINKS);
  const homeOrderRaw=nameArr('homeOrder');
  const homeOrder=homeOrderRaw?[...homeOrderRaw.filter(n=>APPS.some(a=>a[0]===n)),...APPS.map(a=>a[0]).filter(n=>!homeOrderRaw.includes(n))]:undefined;
  const visibleAppsRaw=nameArr('visibleApps');
  const visibleApps=visibleAppsRaw?APPS.map(a=>a[0]).filter(n=>visibleAppsRaw.includes(n)):undefined;
  const extraHomeApps=nameArr('extraHomeApps');
  let emergencySlots:((EmergencyShortcut|null)[])|undefined;
  if(v.emergencySlots!==undefined){
   if(!Array.isArray(v.emergencySlots))badKeys.push('emergencySlots');
   else emergencySlots=Array.from({length:20},(_,i)=>{
    const s=v.emergencySlots[i];
    if(s===undefined||s===null)return null;
    const c=s.contact;
    if(!isObj(s)||!isObj(c)||typeof c.id!=='string'||typeof c.name!=='string'||!Array.isArray(c.phoneNumbers)||!c.phoneNumbers.every((p:any)=>typeof p==='string')||!['call','wa-call','sms','wa-message'].includes(s.action)){discarded++;return null;}
    return {contact:{id:c.id,name:c.name,photoUri:typeof c.photoUri==='string'?c.photoUri:undefined,phoneNumbers:c.phoneNumbers},action:s.action};
   });
  }
  if(v.tileSizes!==undefined&&!isObj(v.tileSizes))badKeys.push('tileSizes');
  const tileSizesRaw=isObj(v.tileSizes)?v.tileSizes:undefined;
  const tileSizes:Record<string,'small'|'medium'|'wide'>|undefined=tileSizesRaw?Object.fromEntries(Object.entries(tileSizesRaw).filter(([k,x])=>typeof x==='string'&&['small','medium','wide'].includes(x as string)).map(([k,x])=>[k,x])) as Record<string,'small'|'medium'|'wide'>:undefined;
  if(tileSizesRaw)discarded+=Object.keys(tileSizesRaw).length-Object.keys(tileSizes||{}).length;
  const appMap=objMap('appMap'),appAliases=objMap('appAliases'),appColors=objMap('appColors'),contactRelationships=objMap('contactRelationships');
  const iconOverridesRaw=objMap('iconOverrides');
  const iconOverrides=iconOverridesRaw?Object.fromEntries(Object.entries(iconOverridesRaw).filter(([,x])=>{const ok=(ICON_NAMES as string[]).includes(x);if(!ok)discarded++;return ok;})) as Record<string,FerIconName>:undefined;
  if(badKeys.length){Alert.alert('Respaldo no válido','Las siguientes partes del archivo están dañadas: '+badKeys.join(', ')+'. No se cambió nada. Exporta de nuevo el respaldo desde FerOs.');return;}
  if(channels)setChannels(channels);
  if(typeof v.font==='number')setFont(Math.max(24,Math.min(48,v.font)));
  if(typeof v.contrast==='boolean')setContrast(v.contrast);
  if(typeof v.voice==='boolean')setVoice(v.voice);
  if(typeof v.singleTap==='boolean')setSingleTap(v.singleTap);
  if(typeof v.highBrightness==='boolean')setHighBrightness(v.highBrightness);
  if(quickLinks)setQuickLinks(quickLinks);
  if(homeOrder)setHomeOrder(homeOrder);
  if(emergencySlots)setEmergencySlots(emergencySlots);
  if(tileSizes)setTileSizes(tileSizes);
  if(appAliases)setAppAliases(appAliases);
  if(appColors)setAppColors(appColors);
  if(appMap)setAppMap(appMap);
  if(contactRelationships)setContactRelationships(contactRelationships);
  if(iconOverrides)setIconOverrides(iconOverrides);
  if(typeof v.ringtoneProtection==='boolean'){setRingtoneProtection(v.ringtoneProtection);void Launcher?.setRingtoneProtection?.(v.ringtoneProtection).catch(()=>{});}
  if(typeof v.autoSpeaker==='boolean'){setAutoSpeaker(v.autoSpeaker);void Launcher?.setAutoSpeakerEnabled?.(v.autoSpeaker).catch(()=>{});}
  if(visibleApps)setVisibleApps(visibleApps);
  if(extraHomeApps)setExtraHomeApps(extraHomeApps);
  if(typeof v.endpoint==='string')setEndpoint(v.endpoint);
  if(typeof v.anon==='string')setAnon(v.anon);
  if(typeof v.consultName==='string')setConsultName(v.consultName);
  if(typeof v.consultPhone==='string')setConsultPhone(v.consultPhone);
  if(typeof v.consultUrl==='string')setConsultUrl(v.consultUrl);
  setImportVisible(false);
  Alert.alert('Respaldo importado','La configuración se guardó en este teléfono.'+(discarded>0?` Se descartaron ${discarded} entradas dañadas.`:''));
 };
 const contactPageCount=5;
 const contactActions=(contact:PhoneContact)=>{
  const phone=contact.phoneNumbers[0]||'';
  if(!phone){Alert.alert(contact.name,'Este contacto no tiene un número telefónico.');return;}
  Alert.alert('¿Qué deseas hacer?',`Seleccionaste a ${contact.name}. Elige cómo quieres comunicarte.`,[
   {text:'Llamar',onPress:()=>{void callContact(phone);}},
   {text:'WhatsApp',onPress:()=>{const digits=phone.replace(/\D/g,'');const waNumber=digits.length===10?`52${digits}`:digits;Linking.openURL(`https://wa.me/${waNumber}`).catch(()=>Alert.alert('WhatsApp','No se pudo abrir WhatsApp.'));}},
   {text:'Mensaje SMS',onPress:()=>{const num=phone.replace(/[^+0-9]/g,'');Linking.openURL(`sms:${num}`).catch(()=>Alert.alert('Mensajes','No se pudo abrir la aplicación de mensajes.'));}},
   {text:'Cancelar',style:'cancel'}
  ]);
 };
 const callContact=async(phone:string)=>{
  const num=phone.replace(/[^\d*#+]/g,'');if(!num)return;
  if(Platform.OS==='android'&&Launcher){
   try{
    let granted=await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.CALL_PHONE);
    if(!granted){
     granted=(await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CALL_PHONE,{title:'Permitir llamadas directas',message:'FerOs abues puede llamar con un solo toque. Si no lo permites, se abrirá el marcador del teléfono con el número listo para que marques tú.',buttonPositive:'Permitir',buttonNegative:'Ahora no'}))===PermissionsAndroid.RESULTS.GRANTED;
    }
    if(granted){await Launcher.callNumber(num);return;}
    // Sin permiso: abrir el marcador del sistema CON el número (nunca un
    // tel: genérico, que se resolvería a la propia FerOs y no marcaría nada).
    if(await Launcher.openSystemDialerWithNumber?.(num))return;
    Alert.alert('Permiso de llamadas','FerOs necesita el permiso de llamadas para marcar directamente y en este teléfono no hay otra aplicación de teléfono para abrir el número. Puedes permitirlo en los ajustes de la aplicación.',[{text:'CANCELAR',style:'cancel'},{text:'ABRIR AJUSTES',onPress:()=>{void Launcher.openAppSettings().catch(()=>{});}}]);
    return;
   }catch(e:any){
    if(e?.code==='NO_SYSTEM_DIALER'){
     Alert.alert('Permiso de llamadas','FerOs necesita el permiso de llamadas para marcar directamente y en este teléfono no hay otra aplicación de teléfono para abrir el número. Puedes permitirlo en los ajustes de la aplicación.',[{text:'CANCELAR',style:'cancel'},{text:'ABRIR AJUSTES',onPress:()=>{void Launcher.openAppSettings().catch(()=>{});}}]);
     return;
    }
   }
  }
  Linking.openURL(`tel:${num}`).catch(()=>Alert.alert('Llamar','No se pudo abrir la aplicación de teléfono.'));
 };

 const once=(fn:()=>void)=>()=>{const now=Date.now();if(now-lastTap.current<DEBOUNCE_MS)return;lastTap.current=now;fn();};
 // Acciones de emergencia. Llamada directa: con permiso CALL_PHONE marca;
 // sin permiso abre el teléfono del sistema con el número (callContact).
 // WhatsApp: enlace oficial con número internacional normalizado; WhatsApp
 // no permite iniciar una llamada por enlace, así que la llamada por
 // WhatsApp abre el chat y avisa que toque el icono de teléfono. Si
 // WhatsApp no está instalado se dice claro y se ofrece llamar o mensaje.
 // Mensajes abre la app de SMS con el número puesto. Ningún permiso extra
 // para WhatsApp ni mensajes.
 const waInternational=(raw:string)=>{
  let digits=raw.replace(/\D/g,'').replace(/^00/,'');
  if(digits.length===10)digits='52'+digits;
  else if(digits.length===13&&digits.startsWith('521'))digits='52'+digits.slice(3);
  return digits;
 };
 const openWhatsAppChat=async(slot:EmergencyShortcut):Promise<boolean>=>{
  const waNumber=waInternational(slot.contact.phoneNumbers[0]||'');
  if(!waNumber)return false;
  try{if(await Linking.canOpenURL('whatsapp://send?phone='+waNumber)){await Linking.openURL('whatsapp://send?phone='+waNumber);return true;}}catch{}
  try{await Linking.openURL('https://wa.me/'+waNumber);return true;}catch{return false;}
 };
 const whatsappMissing=(slot:EmergencyShortcut)=>{
  const phone=(slot.contact.phoneNumbers[0]||'').replace(/[^+0-9]/g,'');
  Alert.alert('WhatsApp no está instalado','En este teléfono no se encontró WhatsApp para comunicarte con '+slot.contact.name+'. Puedes llamarle por teléfono o enviarle un mensaje.',[
   {text:'LLAMAR',onPress:()=>{void callContact(phone);}},
   {text:'MENSAJE',onPress:()=>{Linking.openURL('smsto:'+phone).catch(()=>Alert.alert('Mensajes','No se pudo abrir la aplicación de mensajes.'));}},
   {text:'CANCELAR',style:'cancel'},
  ]);
 };
 const openEmergencyAction=(slot:EmergencyShortcut)=>{
  const phone=(slot.contact.phoneNumbers[0]||'').replace(/[^+0-9]/g,'');
  if(!phone){Alert.alert(slot.contact.name,'Este contacto no tiene un número telefónico. Edítalo en Emergencia y elige a otra persona.');return;}
  if(slot.action==='call'){void callContact(phone);return;}
  if(slot.action==='sms'){
   Linking.openURL('smsto:'+phone).catch(()=>Linking.openURL('sms:'+phone).catch(()=>Alert.alert('Mensajes','No se pudo abrir la aplicación de mensajes. Puedes llamarle por teléfono.',[{text:'LLAMAR',onPress:()=>{void callContact(phone);}},{text:'CANCELAR',style:'cancel'}])));
   return;
  }
  if(slot.action==='wa-message'){
   void openWhatsAppChat(slot).then(ok=>{if(!ok)whatsappMissing(slot);});
   return;
  }
  // Llamada por WhatsApp: primero comprobar que WhatsApp existe.
  void (async()=>{
   let installed=false;
   try{installed=await Linking.canOpenURL('whatsapp://send?phone='+waInternational(phone));}catch{}
   if(!installed&&Launcher){try{installed=(await Launcher.getInstalledApps()).some(a=>WHATSAPP_PKGS.includes(a.packageName));}catch{}}
   if(!installed){whatsappMissing(slot);return;}
   Alert.alert('Llamada por WhatsApp','Se abrirá el chat de '+slot.contact.name+' en WhatsApp. Para llamarle, toca el icono de teléfono arriba del chat.',[
    {text:'ABRIR CHAT',onPress:()=>{void openWhatsAppChat(slot).then(ok=>{if(!ok)whatsappMissing(slot);});}},
    {text:'CANCELAR',style:'cancel'},
   ]);
  })();
 };
 const pickSystemContact=async():Promise<PhoneContact|null>=>{
  if(!ContactsNative?.pickContact)throw new Error('El selector nativo no está disponible.');
  const contact=await ContactsNative.pickContact();
  return contact||null;
 };
 // Primer toque: resalta el elemento, dice su nombre en voz alta y abre
 // tras una pausa breve para alcanzarlo a escuchar (sin voz abre de
 // inmediato). Tocar otro elemento cancela la apertura pendiente y dice el
 // nuevo. Excepción de seguridad: lo destructivo o irreversible (quitar,
 // borrar, restablecer, limpiar historial) pide un segundo toque de
 // confirmación después de decir qué pasará.
 const pendingOpen=useRef<ReturnType<typeof setTimeout>|null>(null);
 const CONFIRM_KEYS=/(^|[-:])(remove|delete|reset|clear)([-:]|$)/;
 const twoTap=(key:string,label:string,fn:()=>void)=>{
  const now=Date.now();
  if(now-lastTap.current<DEBOUNCE_MS&&lastTapKey.current===key)return;
  lastTap.current=now;lastTapKey.current=key;Vibration.vibrate(12);
  if(pendingOpen.current){clearTimeout(pendingOpen.current);pendingOpen.current=null;}
  if(CONFIRM_KEYS.test(key)){
   if(selectedItem!==key){setSelectedItem(key);if(voice)say(label+'. Toca otra vez para confirmar.');return;}
   setSelectedItem(null);fn();return;
  }
  setSelectedItem(key);
  if(voice)say(label);
  const delay=voice?Math.min(1400,550+label.length*22):0;
  if(delay===0){setSelectedItem(null);fn();return;}
  pendingOpen.current=setTimeout(()=>{pendingOpen.current=null;setSelectedItem(null);fn();},delay);
 };
 const refreshInsets=()=>{if(Platform.OS!=='android')return;if(Launcher)Launcher.getInsets().then(setInsets).catch(()=>{});else setInsets(o=>({...o,top:StatusBar.currentHeight||0}));};
 const refreshNative=async()=>{
  refreshInsets();
  try{const ok=await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_CONTACTS);if(ok&&contactsError)ensureContacts();}catch{}
  if(!Launcher)return;
  try{setTorchOn(await Launcher.isTorchOn());}catch{}
  try{setNotifAccess(await Launcher.isNotificationAccessGranted());}catch{}
  try{setNotes(await Launcher.getStoredNotifications());}catch{}
  try{setApps(await Launcher.getInstalledApps());}catch{}
   try{setSmsMessages(await Launcher.getStoredSmsMessages?.()||[]);}catch{}
   try{setSmsPermission(await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECEIVE_SMS));}catch{}
   try{setCallLogPermission(await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_CALL_LOG));}catch{}
   try{setMissedCalls(await Launcher.getMissedCalls?.()||[]);}catch{}
  try{const rows=await AsyncStorage.multiGet(['feros.alarms.v1','feros.medicine.v1']);const parse=(raw:string|null)=>{try{const v=raw?JSON.parse(raw):[];return Array.isArray(v)?v:[];}catch{return[];}};setStripAlarms(parse(rows[0][1]).filter((a:any)=>a&&typeof a.id==='string'&&typeof a.name==='string'&&Number.isInteger(a.hour)&&a.hour>=0&&a.hour<=23&&Number.isInteger(a.minute)&&a.minute>=0&&a.minute<=59&&Array.isArray(a.days)&&a.days.every((d:any)=>Number.isInteger(d)&&d>=0&&d<=6)&&typeof a.enabled==='boolean'&&(a.at===undefined||typeof a.at==='number')));setStripMedicines(parse(rows[1][1]).filter((r:any)=>r&&typeof r.id==='string'&&typeof r.name==='string'&&typeof r.dose==='string'&&Number.isInteger(r.hour)&&r.hour>=0&&r.hour<=23&&Number.isInteger(r.minute)&&r.minute>=0&&r.minute<=59&&Array.isArray(r.days)&&r.days.length>0&&r.days.every((d:any)=>Number.isInteger(d)&&d>=0&&d<=6)));}catch{}
  try{const status=await Launcher.getDeviceStatus?.();if(status)setDeviceStatus(status);}catch{}
  try{const vol=await Launcher.getMusicVolume?.();if(vol)setVolumeLow(!!vol.low);}catch{}
 };
 const refreshRef=useRef(refreshNative);refreshRef.current=refreshNative;
 useEffect(()=>{
  refreshRef.current();const t=setTimeout(()=>refreshInsets(),700);
  // Número que llegó por un ACTION_DIAL entrante (otra app pidió marcar y
  // Android resolvió a FerOs): abrir el marcador interno con el número puesto.
  const openDialWith=(n:string)=>{if(!n)return;setDialerInitialNumber(n);setPhoneVisible(true);void loadCallLog();ensureContacts();};
  void Launcher?.takePendingDialNumber?.().then(openDialWith).catch(()=>{});
  const dialSub=DeviceEventEmitter.addListener('LauncherDial',(e:{number?:string})=>openDialWith(e?.number||''));
  const st=AppState.addEventListener('change',s=>{if(s==='active')refreshRef.current();});
  const dim=Dimensions.addEventListener('change',()=>refreshInsets());
  const tor=DeviceEventEmitter.addListener('TorchStateChanged',(e:{on:boolean})=>setTorchOn(!!e.on));
  const wa=DeviceEventEmitter.addListener('DeviceNotification',(n:WaNote)=>setNotes(old=>[n,...old.filter(x=>x.key!==n.key)].slice(0,60)));
  return()=>{clearTimeout(t);st.remove();dim.remove();tor.remove();wa.remove();dialSub.remove();};
 },[]);
 const toggleTorch=async()=>{
  if(!Launcher){Alert.alert('Linterna','La linterna no está incluida en esta compilación.');return;}
  try{const next=await Launcher.setTorch(!torchOn);setTorchOn(next);if(voice)say(next?'Linterna encendida':'Linterna apagada');}
  catch(e:any){const c=e?.code;Alert.alert('Linterna',c==='NO_FLASH'?'Este teléfono no tiene linterna disponible.':c==='TORCH_IN_USE'?'La linterna está en uso por otra aplicación, por ejemplo la cámara. Ciérrala e intenta de nuevo.':'No se pudo cambiar el estado de la linterna.');try{setTorchOn(await Launcher.isTorchOn());}catch{}}
 };
 const scheduleAlarmNative=async(alarm:AlarmItem,at:Date):Promise<boolean>=>{
  if(Platform.OS!=='android'||!Launcher?.scheduleAlarm){
   Alert.alert('Alarmas','Las alarmas no están incluidas en esta compilación.');
   return false;
  }
  try{
   if(Platform.Version>=33){
    const notif=await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as any,{title:'Permitir notificaciones de alarmas',message:'FerOs necesita permiso para mostrar la alarma en pantalla completa cuando suene.',buttonPositive:'Permitir',buttonNegative:'Ahora no'});
    if(notif!==PermissionsAndroid.RESULTS.GRANTED){Alert.alert('Notificaciones','Permite las notificaciones para que la alarma se vea en pantalla completa.');return false;}
   }
   const fullScreen=await Launcher.requestFullScreenAlarmPermission?.();
   if(fullScreen===false){Alert.alert('Pantalla completa','Activa el permiso de pantalla completa para FerOs y vuelve a guardar la alarma.');return false;}
   const exact=await Launcher.requestExactAlarmPermission?.();
   if(exact===false){Alert.alert('Permiso necesario','Activa “Alarmas y recordatorios” para FerOs y vuelve a guardar la alarma.');return false;}
   return await Launcher.scheduleAlarm(alarm.id,alarm.name,at.getTime(),alarm.hour,alarm.minute,JSON.stringify(alarm.days));
  }catch{return false;}
 };
 const cancelAlarmNative=async(id:string)=>{try{await Launcher?.cancelAlarm?.(id);}catch{}};
 const openPackages=async(pkgs:string[])=>{if(!Launcher)return false;for(const p of pkgs){try{if(await Launcher.openApp(p))return true;}catch{}}return false;};
 const openTileApp=async(name:string)=>{
  if(!Launcher){Alert.alert(name,'Esta función no está incluida en esta compilación.');return;}
  const assigned=appMap[name];if(assigned&&await openPackages([assigned]))return;
  const d=APP_DEFAULTS[name];
  if(d?.packages&&await openPackages(d.packages))return;
  if(d?.category){try{if(await Launcher.openCategory(d.category))return;}catch{}}
  if(d?.url){Linking.openURL(d.url).catch(()=>{});return;}
  if(name==='RADIO'){
   Alert.alert('Radio en el teléfono','Este teléfono no tiene aplicación de radio FM. ¿Quieres buscar radio en vivo en internet? Se abrirá fuera de FerOs.',[
    {text:'Buscar radio en vivo',onPress:()=>{Linking.openURL('https://www.youtube.com/results?search_query='+encodeURIComponent('radio en vivo México')).catch(()=>Alert.alert('Radio','No se pudo abrir la búsqueda de radio.'));}},
    {text:'Elegir aplicación',onPress:()=>setPickFor(name)},
    {text:'Cancelar',style:'cancel'}
   ]);
   return;
  }
  Alert.alert(name,'No se encontró una aplicación para este botón. Elige una en Ajustes → Aplicaciones de los botones.',[{text:'Elegir ahora',onPress:()=>setPickFor(name)},{text:'Cancelar',style:'cancel'}]);
 };
 const openWhatsApp=async(pkg?:string)=>{const list=pkg?[pkg,...WHATSAPP_PKGS.filter(p=>p!==pkg)]:WHATSAPP_PKGS;if(await openPackages(list))return;Alert.alert('WhatsApp','WhatsApp no está instalado en este teléfono.');};
 const grantNotifAccess=()=>{if(!Launcher){Alert.alert('Notificaciones','Esta compilación no incluye el lector de notificaciones.');return;}Launcher.openNotificationAccessSettings().catch(()=>Alert.alert('Notificaciones','No se pudo abrir los ajustes de Android.'));};
 const clearNotes=()=>{setNotes([]);Launcher?.clearStoredNotifications().catch(()=>{});};
 const refresh=async()=>{
  if(!endpoint.trim()){Alert.alert('Falta configurar videos','En Configuración agrega la URL de la función segura de Supabase.');return;}
  const entries=channels.map((url,index)=>({url:url.trim(),index})).filter(x=>x.url);if(!entries.length)return;
  setBusy(true);setFeedErrors({});const results=await Promise.allSettled(entries.map(async x=>{const r=await fetch(endpoint.trim(),{method:'POST',headers:{'Content-Type':'application/json','apikey':anon,'Authorization':`Bearer ${anon}`},body:JSON.stringify({channelUrl:x.url,limit:VIDEOS_PER_CHANNEL})});const data=await r.json();if(!r.ok)throw new Error(data.error||`Canal ${x.index+1}: HTTP ${r.status}`);return [x.index,{channelTitle:data.channelTitle||`CANAL ${x.index+1}`,videos:Array.isArray(data.videos)?data.videos.slice(0,VIDEOS_PER_CHANNEL):[]}] as const;}));const nextFeeds:Record<number,Feed>={};const nextErrors:Record<number,string>={};results.forEach((result,i)=>{const index=entries[i].index;if(result.status==='fulfilled')nextFeeds[index]=result.value[1];else nextErrors[index]=result.reason instanceof Error?result.reason.message:'No se pudo cargar este canal.';});setFeeds(old=>({...old,...nextFeeds}));setFeedErrors(nextErrors);setBusy(false);if(results.every(x=>x.status==='rejected'))Alert.alert('No se pudieron cargar los videos','Revisa la conexión, el enlace y la configuración de Supabase.');
 };
 useEffect(()=>{if(page===3&&channels.some(x=>x.trim())&&endpoint.trim())refresh();},[page,channels,endpoint]);
 const saveChannel=()=>{const value=draft.trim();if(!/^https?:\/\/(www\.)?(youtube\.com|m\.youtube\.com)\/(\@[^/]+|channel\/UC[a-zA-Z0-9_-]+)/i.test(value)){Alert.alert('Enlace no válido','Pega un enlace de canal de YouTube /@usuario o /channel/ID.');return;}if(edit===null)return;setChannels(old=>old.map((v,i)=>i===edit?value:v));setFeeds(old=>{const next={...old};delete next[edit];return next;});setFeedErrors(old=>{const next={...old};delete next[edit];return next;});setEdit(null);setDraft('');if(voice)say('Canal guardado');};
 const openVideo=(id:string)=>Linking.openURL(`https://www.youtube.com/watch?v=${id}`).catch(()=>Alert.alert('YouTube','No se pudo abrir el video.'));
 const dark=contrast,bg=dark?'#000':'#F3F5F8',card=dark?'#171717':'#FFFFFF',fg=dark?'#FFF':'#17212B',muted=dark?'#EAEAEA':'#536170';
 const title=(s:string)=><Text style={[styles.title,{color:fg,fontSize:font+8}]}>{s}</Text>;
 const iconFor=(name:string):FerIconName=>({'LLAMAR':'phone','MENSAJES':'messages','CONTACTOS':'contacts','WHATSAPP':'whatsapp','LINTERNA':'flashlight','RADIO':'radio','YOUTUBE':'youtube','CALCULADORA':'calculator','CÁMARA':'camera','MEDICINAS':'medicine','GALERÍA':'gallery','COMPRAS':'shopping','ALARMAS':'alarm','AYUDA':'help'} as Record<string,FerIconName>)[name]||'apps';
 const tile=(name:string,glyph:string,i:number,inHome=false)=>{
   const assigned=apps.find(a=>a.packageName===appMap[name]);const isTorch=name==='LINTERNA';const lit=isTorch&&torchOn;
   const label=appAliases['builtin:'+name]||name;
   return <SoftAppCard key={name} label={lit?'Linterna encendida':label} glyph={glyph} lit={lit} selected={selectedItem==='tile:'+name} editing={inHome&&editHome} removeSelected={selectedItem==='remove-tile:'+name} onRemove={()=>twoTap('remove-tile:'+name,'Quitar '+label+' de Inicio',()=>{setVisibleApps(old=>old.filter(x=>x!==name));if(voice)say(label+' se quitó de Inicio. Puedes volver a agregarlo con Agregar aplicación.');})} iconName={iconOverrides['builtin:'+name]||iconFor(name)} icon={assigned?.icon?'data:image/png;base64,'+assigned.icon:undefined} color="#315D86" onPress={()=>twoTap('tile:'+name,label,()=>{setAllAppsVisible(false);if(name==='CONTACTOS'){setContactsTab('all');go(1);}else if(name==='LLAMAR'){setPhoneVisible(true);void loadCallLog();ensureContacts();}else if(name==='WHATSAPP')go(5);else if(name==='MEDICINAS')setActiveFeature('medicine');else if(name==='GALERÍA')setActiveFeature('gallery');else if(name==='COMPRAS')setActiveFeature('shopping');else if(name==='ALARMAS')setActiveFeature('alarms');else if(name==='AYUDA')setActiveFeature('help');else if(isTorch)void toggleTorch();else void openTileApp(name);})}/>;
  };
 const MENU_THEMES=[
  {icon:'apps' as FerIconName,title:'INICIO',subtitle:'Tus aplicaciones más usadas, en botones grandes.',bg:'#DCEEFF',band:'#B9D9F7',band2:'#8FC1F2',accent:'#1D5FA8'},
  {icon:'contacts' as FerIconName,title:'CONTACTOS',subtitle:'Tu agenda completa y tus personas de emergencia.',bg:'#DDF8E9',band:'#B7EBCB',band2:'#83D9A6',accent:'#147A45'},
  {icon:'bell' as FerIconName,title:'NOTIFICACIONES',subtitle:'Tus avisos recientes, explicados en palabras claras.',bg:'#FFF3D6',band:'#FFE3A3',band2:'#FFCE6B',accent:'#9A6200'},
  {icon:'youtube' as FerIconName,title:'VIDEOS',subtitle:'Tus canales de YouTube favoritos.',bg:'#FFE3E0',band:'#FFC4BC',band2:'#FF9D8F',accent:'#B3261E'},
  {icon:'settings' as FerIconName,title:'CONFIGURACIÓN',subtitle:'Ajustes de accesibilidad, enlaces y aplicaciones.',bg:'#E7E4F7',band:'#CFC6F2',band2:'#AC9DE8',accent:'#4B3A9E'},
  {icon:'whatsapp' as FerIconName,title:'WHATSAPP',subtitle:'Conversaciones recientes de WhatsApp.',bg:'#DFF5E3',band:'#B9E7C3',band2:'#7FD69A',accent:'#128C4A'},
 ];
 const menuHeader=(idx:number)=>{const t=MENU_THEMES[idx];return <View style={[styles.menuHeader,{backgroundColor:dark?'#111111':t.band,borderColor:dark?'#FFFFFF':t.band2}]}>
   {!dark?<><View pointerEvents="none" style={[styles.menuBand,{backgroundColor:t.band2,top:0,height:'38%'}]}/><View pointerEvents="none" style={[styles.menuBand,{backgroundColor:t.accent,top:0,height:8,opacity:0.85}]}/></>:null}
   <View style={styles.menuIconCircle}><FerIcon name={t.icon} size={52}/></View>
   <View style={{flex:1}}><Text style={[styles.menuTitle,{color:dark?fg:'#17212B',fontSize:font+6}]}>{t.title}</Text><Text style={[styles.menuSubtitle,{color:dark?muted:'#37474F'}]}>{t.subtitle}</Text></View>
  </View>;};
 const noteRow=(n:WaNote)=><TouchableOpacity key={n.key} style={styles.note} onPress={()=>twoTap('notification:'+n.key,n.sender||n.appName||'Notificación',()=>{if(WHATSAPP_PKGS.includes(n.packageName))void openWhatsApp(n.packageName);else void openPackages([n.packageName]);})}><Text style={{color:fg,fontWeight:'900',fontSize:Math.max(16,font-6)}} numberOfLines={1}>{n.sender||n.appName||'Notificación'}</Text><Text style={{color:muted,fontSize:12,fontWeight:'800'}}>{n.appName||n.packageName}</Text><Text style={{color:muted}} numberOfLines={2}>{n.text}</Text><Text style={{color:muted,fontSize:12}}>{new Date(n.time).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'})}</Text></TouchableOpacity>;
 const whatsappNotes=notes.filter(n=>WHATSAPP_PKGS.includes(n.packageName));
 const unifiedMessages=[...smsMessages.map(m=>({id:'sms:'+m.id,sender:m.sender,text:m.text,timestamp:m.timestamp,source:'SMS' as const})),...whatsappNotes.map(n=>({id:'wa:'+n.key,sender:n.sender||n.appName||'WhatsApp',text:n.text,timestamp:n.time,source:'WHATSAPP' as const}))].sort((a,b)=>b.timestamp-a.timestamp);
 type StripItem={key:string;icon:FerIconName;title:string;text:string;when:string;explanation:string;action:()=>void};
 const nextMedicine=stripMedicines.map(r=>{for(let d=0;d<8;d++){const c=new Date();c.setDate(c.getDate()+d);c.setHours(r.hour,r.minute,0,0);if(c.getTime()>Date.now()&&(r.days.length===0||r.days.includes(c.getDay())))return {r,at:c};}return null;}).filter((x):x is {r:Reminder;at:Date}=>x!==null).sort((a,b)=>a.at.getTime()-b.at.getTime())[0]||null;
 const nextStripAlarm=stripAlarms.map(a=>({a,at:nextAlarmTime(a)})).filter((x):x is {a:AlarmItem;at:Date}=>x.at!==null).sort((x,y)=>x.at.getTime()-y.at.getTime())[0]||null;
 const stripItems:StripItem[]=[
  ...(nextStripAlarm?[{key:'alarm:'+nextStripAlarm.a.id,icon:'alarm' as FerIconName,title:'Alarma · '+nextStripAlarm.a.name,text:'Sonará a las '+formatAlarmTime(nextStripAlarm.a.hour,nextStripAlarm.a.minute),when:nextStripAlarm.at.toLocaleDateString('es-MX',{weekday:'long',day:'numeric',month:'long'}),explanation:'Es una alarma que tú creaste en FerOs. Si la tocas, se abre Alarmas para verla o cambiarla. Si la ignoras, sonará igual a su hora.',action:()=>setActiveFeature('alarms')}]:[]),
  ...(nextMedicine?[{key:'medicine:'+nextMedicine.r.id,icon:'medicine' as FerIconName,title:(nextMedicine.r.kind==='appointment'?'Cita · ':'Medicina · ')+nextMedicine.r.name,text:(nextMedicine.r.dose?nextMedicine.r.dose+' · ':'')+'a las '+formatAlarmTime(nextMedicine.r.hour,nextMedicine.r.minute),when:nextMedicine.at.toLocaleDateString('es-MX',{weekday:'long',day:'numeric',month:'long'}),explanation:'Es tu recordatorio de FerOs. Si lo tocas, se abre Medicinas para verlo o cambiarlo. Si lo ignoras, la alarma sonará a su hora de todas formas.',action:()=>setActiveFeature('medicine')}]:[]),
  ...missedCalls.slice(0,3).map(call=>({key:'missed:'+call.number,icon:'phone' as FerIconName,title:'Llamada perdida · '+call.name,text:call.name+' te llamó '+call.count+(call.count===1?' vez':' veces')+'.',when:new Date(call.timestamp).toLocaleString('es-MX',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}),explanation:'Alguien te llamó y no contestaste. Si tocas este aviso, FerOs devuelve la llamada a esa persona. Si lo ignoras, no pasa nada.',action:()=>{void callContact(call.number);}})),
  ...whatsappNotes.slice(0,4).map(n=>({key:'wa:'+n.key,icon:'whatsapp' as FerIconName,title:'WhatsApp · '+(n.sender||'Chat'),text:n.text,when:new Date(n.time).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'}),explanation:'Es un mensaje de WhatsApp. Si lo tocas, se abre WhatsApp en esa conversación para leerlo y responder. Si lo ignoras, el mensaje se queda guardado en WhatsApp.',action:()=>{void openWhatsApp(n.packageName);}})),
  ...smsMessages.slice(0,3).map(m=>({key:'sms:'+m.id,icon:'messages' as FerIconName,title:'Mensaje SMS · '+m.sender,text:m.text,when:new Date(m.timestamp).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'}),explanation:'Es un mensaje de texto (SMS). Si lo tocas, se abre la aplicación de mensajes. Si no conoces a quien lo envió, no toques enlaces dentro del mensaje.',action:()=>{Linking.openURL('sms:'+m.sender).catch(()=>Alert.alert('Mensajes','No se pudo abrir la aplicación de mensajes.'));}})),
  ...notes.filter(n=>!WHATSAPP_PKGS.includes(n.packageName)).slice(0,3).map(n=>({key:'note:'+n.key,icon:'bell' as FerIconName,title:(n.appName||'Aplicación')+' · '+(n.sender||'Aviso'),text:n.text,when:new Date(n.time).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'}),explanation:'Es un aviso de otra aplicación. Si lo tocas, se abre esa aplicación. Si lo ignoras, el aviso se queda en la pantalla de Notificaciones.',action:()=>{void openPackages([n.packageName]).then(ok=>{if(!ok)go(2);});}})),
 ];
 const moveHomeApp=(name:string,delta:number)=>setHomeOrder(old=>{const list=old.filter(x=>APPS.some(a=>a[0]===x));const i=list.indexOf(name),j=i+delta;if(i<0||j<0||j>=list.length)return list;const next=[...list];[next[i],next[j]]=[next[j],next[i]];return next;});
 const openYouTubeSearch=()=>{const q=channelSearch.trim();if(!q){Alert.alert('Buscar canal','Escribe el nombre del canal que deseas encontrar.');return;}Linking.openURL('https://www.youtube.com/results?search_query='+encodeURIComponent(q)).catch(()=>Alert.alert('YouTube','No se pudo abrir la búsqueda.'));};
 // «Asistente»: ejecuta la intención del motor de voz con las funciones
 // reales de la app. Llamar NO pide confirmación; crear alarma/medicina
 // o comprar sí pide SÍ/NO: la pantalla reenvía con confirmed:true.
 const findContactByVoice=(query:string)=>{
  const q=normalizeVoice(query||'').trim();if(!q)return null;
  const exact=contacts.find(c=>normalizeVoice(c.name)===q);
  if(exact)return exact;
  return contacts.find(c=>normalizeVoice(c.name).includes(q)||q.includes(normalizeVoice(c.name)))||null;
 };
 const openFeatureByVoice=(feature:string)=>{
  setTalkVisible(false);
  switch(feature){
   case 'inicio':case 'hoy':go(0);return;
   case 'telefono':setPhoneVisible(true);void loadCallLog();ensureContacts();return;
   case 'whatsapp':go(5);return;
   case 'mensajes':void openTileApp('MENSAJES');return;
   case 'contactos':setContactsTab('all');go(1);return;
   case 'emergencia':goEmergency();return;
   case 'camara':void openTileApp('CÁMARA');return;
   case 'galeria':setActiveFeature('gallery');return;
   case 'radio':void openTileApp('RADIO');return;
   case 'youtube':go(3);return;
   case 'calculadora':void openTileApp('CALCULADORA');return;
   case 'compras':setActiveFeature('shopping');return;
   case 'medicinas':setActiveFeature('medicine');return;
   case 'alarmas':setActiveFeature('alarms');return;
   case 'aplicaciones':setAllAppsVisible(true);return;
   case 'ajustes':go(4);return;
   case 'notificaciones':go(2);return;
   case 'ayuda':setActiveFeature('help');return;
   case 'controles':go(0);setQuickPanelVisible(true);return;
   default:go(0);
  }
 };
 const handleVoiceCommand=(intent:VoiceIntent,_raw:string)=>{
  const confirmed=!!intent.confirmed;
  if(intent.type==='open'){openFeatureByVoice(String(intent.feature||'inicio'));return;}
  if(intent.type==='torch'){
   const want=!!intent.on;
   if(want!==torchOn)void toggleTorch();
   return {reply:want?'Linterna encendida.':'Linterna apagada.'};
  }
  if(intent.type==='volume'){
   if(intent.dir==='down')return {reply:'Para bajar el volumen usa los botones del costado del teléfono. Te abro los controles.' ,helpFeature:'controles'};
   void Launcher?.setMusicVolumeMax?.().then(()=>setVolumeLow(false)).catch(()=>{});
   return {reply:'Volumen al máximo.'};
  }
  if(intent.type==='brightness'){
   const want=intent.dir!=='down';setHighBrightness(want);
   return {reply:want?'Brillo alto encendido.':'Brillo normal.'};
  }
  if(intent.type==='call'||intent.type==='whatsappChat'){
   const query=String(intent.query||'');
   const digits=query.replace(/\D/g,'');
   const contact=findContactByVoice(query);
   const phone=contact?.phoneNumbers[0]||(digits.length>=7?digits:'');
   const name=contact?.name||phone;
   if(!phone)return {reply:'No encontré a '+query+' en tu agenda. Te abro Contactos para que lo busques.',helpFeature:'contactos'};
   // Sin confirmación para llamar: se anuncia y se llama directo.
   say(intent.type==='call'?'Llamando a '+name+'.':'Abriendo el chat de WhatsApp de '+name+'.');
   setTalkVisible(false);
   if(intent.type==='call'){void callContact(phone);}
   else{const wa=waInternational(phone);Linking.openURL('whatsapp://send?phone='+wa).catch(()=>Linking.openURL('https://wa.me/'+wa).catch(()=>Alert.alert('WhatsApp','No se pudo abrir WhatsApp.')));}
   return;
  }
  if(intent.type==='createAlarm'||intent.type==='createMedicine'){
   const hour=Number(intent.hour),minute=Number(intent.minute||0);
   if(!Number.isInteger(hour)||hour<0||hour>23)return {reply:'No entendí la hora. Dime por ejemplo: pon una alarma a las seis y media de la mañana.'};
   const label=String(intent.label||intent.name||(intent.type==='createAlarm'?'Alarma':'Medicina'));
   const horaTxt=String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0');
   if(!confirmed)return {needsConfirm:'Voy a crear '+(intent.type==='createAlarm'?'la alarma ':'el recordatorio de medicina ')+'«'+label+'» a las '+horaTxt+', ¿sí o no?'};
   void (async()=>{
    try{
     if(intent.type==='createAlarm'){
      const raw=await AsyncStorage.getItem('feros.alarms.v1');const list=raw?JSON.parse(raw):[];
      const item={id:'voz-'+Date.now(),name:label,hour,minute,days:[0,1,2,3,4,5,6],enabled:true};
      const at=nextAlarmTime(item as AlarmItem);
      if(at)await scheduleAlarmNative(item as AlarmItem,at);
      await AsyncStorage.setItem('feros.alarms.v1',JSON.stringify([...(Array.isArray(list)?list:[]),item]));
     }else{
      const raw=await AsyncStorage.getItem('feros.medicine.v1');const list=raw?JSON.parse(raw):[];
      const item={id:'voz-'+Date.now(),name:label,dose:'',hour,minute,days:[0,1,2,3,4,5,6],kind:'medicine'};
      await AsyncStorage.setItem('feros.medicine.v1',JSON.stringify([...(Array.isArray(list)?list:[]),item]));
      const at=new Date();at.setHours(hour,minute,0,0);if(at.getTime()<=Date.now())at.setDate(at.getDate()+1);
      await Launcher?.scheduleMedicineAlarm?.(item.id,item.name,item.dose,at.getTime(),undefined,JSON.stringify(item.days),'medicine').catch(()=>{});
     }
     refreshNative();
    }catch{}
   })();
   return {reply:'Listo, quedó a las '+horaTxt+'.'};
  }
  if(intent.type==='addShopping'){
   const product=String(intent.product||'').trim();
   if(!product)return {reply:'No entendí qué producto. Dime por ejemplo: agrega tortillas de maíz.'};
   const price=typeof intent.price==='number'?intent.price:0;
   if(!confirmed)return {needsConfirm:'Voy a agregar «'+product+'» a tu lista de compras'+(price>0?' por $'+price.toFixed(2):'')+', ¿sí o no?'};
   void (async()=>{
    try{
     const raw=await AsyncStorage.getItem('feros.shopping.v1');const v=raw?JSON.parse(raw):{};
     const items=Array.isArray(v.items)?v.items:[];
     items.push({id:'voz-'+Date.now(),name:product,qty:1,price,bought:false});
     const history=Array.isArray(v.history)?v.history:[];
     await AsyncStorage.setItem('feros.shopping.v1',JSON.stringify({budget:typeof v.budget==='string'?v.budget:'',items,history:[product,...history.filter((h:string)=>h!==product)].slice(0,200)}));
    }catch{}
   })();
   return {reply:'Listo, agregué '+product+' a tu lista.',helpFeature:'compras'};
  }
  if(intent.type==='info'){
   if(intent.topic==='hora')return {reply:'Son las '+time.toLocaleTimeString('es-MX',{hour:'numeric',minute:'2-digit',hour12:true})+'.'};
   if(intent.topic==='fecha')return {reply:'Hoy es '+time.toLocaleDateString('es-MX',{weekday:'long',day:'numeric',month:'long'})+'.'};
   if(intent.topic==='bateria')return {reply:deviceStatus.battery>0?'La batería va en '+deviceStatus.battery+' por ciento.':'No pude leer la batería en este momento.'};
   if(intent.topic==='avisos')return {reply:stripItems.length?'Tienes '+stripItems.length+(stripItems.length===1?' aviso: ':' avisos. El primero: ')+stripItems[0].title+'.':'No tienes avisos nuevos.',helpFeature:'notificaciones'};
   if(intent.topic==='hoy'){
    const parts:string[]=[];
    if(nextStripAlarm)parts.push('alarma '+nextStripAlarm.a.name+' a las '+formatAlarmTime(nextStripAlarm.a.hour,nextStripAlarm.a.minute));
    if(nextMedicine)parts.push((nextMedicine.r.kind==='appointment'?'cita ':'medicina ')+nextMedicine.r.name);
    return {reply:parts.length?'Lo próximo de hoy: '+parts.join(' y ')+'.':'Hoy no tienes alarmas ni medicinas próximas.'};
   }
  }
  return {reply:'No te entendí. Puedes decirme: llama a alguien, abre compras, pon una alarma, o pregúntame cómo hacer algo.'};
 };
 return <View style={[styles.root,{backgroundColor:dark?bg:MENU_THEMES[page].bg,paddingTop:insets.top+4,paddingLeft:insets.left,paddingRight:insets.right}]} >
  {!dark?['#FFFFFF',MENU_THEMES[page].bg].map((color,index)=><View key={'pastel-gradient-'+index} pointerEvents="none" style={{position:'absolute',left:0,right:0,top:0,height:Dimensions.get('window').height*(index===0?0.32:0.55),backgroundColor:color,opacity:index===0?0.75:0.45}}/>):null}
  <StatusBar hidden={true} translucent={true} backgroundColor="transparent" barStyle={dark?'light-content':'dark-content'}/>
  <View style={styles.top}>
   <Text style={{color:fg,fontWeight:'900',fontSize:14,flex:1}}>🔋 {deviceStatus.battery}%   {deviceStatus.wifi?'Wi-Fi conectado':'Wi-Fi apagado'}   {deviceStatus.mobile?'Red móvil':'Sin red móvil'}</Text>
   <HoldToOpenSettings onUnlock={()=>go(4)} color={fg}/>
   <Text style={{color:fg,fontWeight:'900',marginLeft:8}}>{page+1}/6</Text>
  </View>
  <ScrollView ref={scroll} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={e=>{const p=Math.max(0,Math.min(5,Math.round(e.nativeEvent.contentOffset.x/width)));if(p!==pageRef.current){setPage(p);setSelectedItem(null);if(voiceRef.current)say(PAGE_NAMES[p]);}}}>
   <ScrollView nestedScrollEnabled style={{width}} contentContainerStyle={{padding:16}} onScroll={(e:any)=>setHomeScrollY(e.nativeEvent.contentOffset.y)} scrollEventThrottle={32}>
    {menuHeader(0)}
    <View style={styles.clockRow}>
     <TouchableOpacity accessibilityRole="button" accessibilityLabel="Abrir Alarmas" style={styles.clockSide} onPress={()=>twoTap('clock-alarms','Alarmas',()=>setActiveFeature('alarms'))}>
      <FerIcon name="alarm" size={44}/>
      <Text style={styles.clockSideText}>ALARMAS</Text>
     </TouchableOpacity>
     <Text style={[styles.time,{color:fg}]} numberOfLines={1} adjustsFontSizeToFit>{time.toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit',hour12:true})}</Text>
     <TouchableOpacity accessibilityRole="button" accessibilityLabel={torchOn?'Apagar linterna':'Encender linterna'} accessibilityState={{selected:torchOn}} style={[styles.clockSide,torchOn&&{backgroundColor:'#FFF3C4'}]} onPress={()=>twoTap('clock-torch',torchOn?'Apagar linterna':'Linterna',()=>{void toggleTorch();})}>
      <FerIcon name="flashlight" size={44}/>
      <Text style={styles.clockSideText}>{torchOn?'ENCENDIDA':'LINTERNA'}</Text>
     </TouchableOpacity>
    </View>
    <Text style={[styles.dateLine,{color:muted}]} numberOfLines={1} adjustsFontSizeToFit>{time.toLocaleDateString('es-MX',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).toUpperCase()}</Text>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={'Notificaciones, '+stripItems.length+' avisos. Toca para '+(notifOpen?'cerrar':'ver')} accessibilityState={{expanded:notifOpen}} style={styles.notifStrip} onPress={()=>twoTap('notif-strip',notifOpen?'Cerrar notificaciones':'Notificaciones, '+stripItems.length+' avisos',()=>setNotifOpen(v=>!v))}>
     <FerIcon name="bell" size={26}/>
     <Text style={styles.notifStripText}>Notificaciones</Text>
     {stripItems.length?<Text style={styles.notifCount}>{stripItems.length} {stripItems.length===1?'nueva':'nuevas'}</Text>:null}
     <Text style={styles.notifChevron}>{notifOpen?'▲':'▼'}</Text>
    </TouchableOpacity>
    {notifOpen?<View style={styles.notifPanel}>
     {stripItems.length?stripItems.map(item=><TouchableOpacity key={item.key} accessibilityRole="button" accessibilityLabel={item.title+'. '+item.explanation} style={styles.notifItem} onPress={()=>twoTap('strip:'+item.key,item.title,item.action)}>
      <FerIcon name={item.icon} size={40}/>
      <View style={{flex:1}}>
       <Text style={styles.notifTitle}>{item.title}</Text>
       <Text style={styles.notifText} numberOfLines={2}>{item.text}</Text>
       <Text style={styles.notifWhen}>{item.when}</Text>
       <Text style={styles.notifExplain}>{item.explanation}</Text>
      </View>
     </TouchableOpacity>):<Text style={styles.notifEmpty}>{notifAccess?'No hay notificaciones recientes. Cuando llegue un mensaje, una llamada perdida o se acerque una alarma, aparecerá aquí explicado en palabras claras.':'Para ver aquí tus mensajes, activa el acceso a notificaciones de FerOs en la pantalla NOTIFICACIONES.'}</Text>}
     {!callLogPermission?<TouchableOpacity style={[styles.refresh,{backgroundColor:'#315D86',marginTop:10,marginBottom:0}]} onPress={()=>twoTap('missed-permission','Mostrar llamadas perdidas',async()=>{const result=await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.READ_CALL_LOG,{title:'Permitir historial de llamadas',message:'FerOs necesita permiso para mostrar llamadas perdidas con nombres sencillos.',buttonPositive:'Permitir',buttonNegative:'Ahora no'});const ok=result===PermissionsAndroid.RESULTS.GRANTED;setCallLogPermission(ok);if(ok)setMissedCalls(await Launcher?.getMissedCalls?.()||[]);})}>
      <Text style={styles.white}>MOSTRAR LLAMADAS PERDIDAS</Text>
     </TouchableOpacity>:null}
     <TouchableOpacity onPress={()=>twoTap('notif-all','Ver todas las notificaciones',()=>{setNotifOpen(false);go(2);})}>
      <Text style={styles.notifAll}>VER TODAS LAS NOTIFICACIONES →</Text>
     </TouchableOpacity>
    </View>:null}
     <TouchableOpacity accessibilityRole="button" accessibilityLabel="Asistente. Toca una vez y te escucha" style={{backgroundColor:'#FF6B35',borderRadius:22,minHeight:78,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:12,marginTop:12,elevation:4,borderWidth:selectedItem==='talk-feros'?5:0,borderColor:'#FFB72B'}} onPress={()=>twoTap('talk-feros','Asistente',()=>setTalkVisible(true))}>
      <Text style={{fontSize:34}}>🎤</Text>
      <View><Text style={{color:'#FFFFFF',fontSize:24,fontWeight:'900'}}>Asistente</Text><Text style={{color:'#FFF3E8',fontSize:16,fontWeight:'700'}}>Toca una vez y te escucho</Text></View>
     </TouchableOpacity>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ir a Contactos de emergencia" onPress={()=>twoTap('swipe-emergency','Contactos de emergencia',goEmergency)} style={styles.swipeHint}>
     <Text style={styles.swipeHintText}>Desliza a la izquierda · Emergencia</Text>
     <View style={styles.pagerDots}><View style={[styles.pagerDot,styles.pagerDotActive]}/><View style={styles.pagerDot}/><Text style={styles.pagerText}>1 de 2</Text></View>
    </TouchableOpacity>
{editHome?<View style={styles.editBanner}>
     <Text style={styles.editBannerTitle}>✏️ Estás editando Inicio</Text>
     <Text style={styles.editBannerText}>Toca «✕ QUITAR» en lo que no quieras ver aquí. Para poner algo nuevo, toca «＋ AGREGAR APLICACIÓN». Cuando termines, toca «LISTO». Nada se borra del teléfono: solo cambia esta pantalla.</Text>
     <TouchableOpacity accessibilityRole="button" accessibilityLabel="Agregar aplicación a Inicio" style={styles.addAppButton} onPress={()=>twoTap('add-app-home','Agregar aplicación',()=>{Launcher?.getInstalledApps().then(setApps).catch(()=>{});setAppSearch('');setHomePicker(true);})}><Text style={styles.addAppText}>＋ AGREGAR APLICACIÓN</Text></TouchableOpacity>
    </View>:null}
    <View style={styles.homeButtonsRow}>
     <TouchableOpacity accessibilityRole="button" accessibilityLabel="Aplicaciones. Ver todas las aplicaciones" style={[styles.appsButton,selectedItem==='all-apps'&&styles.homeButtonSelected]} onPress={()=>twoTap('all-apps','Aplicaciones. Todas las aplicaciones del teléfono',()=>{Launcher?.getInstalledApps().then(setApps).catch(()=>{});setAppSearch('');setAllAppsVisible(true);})}>
      <View style={styles.appsIconCircle}><FerIcon name="apps" size={40}/></View>
      <Text style={styles.appsButtonText}>APLICACIONES</Text>
     </TouchableOpacity>
     <TouchableOpacity accessibilityRole="button" accessibilityLabel={editHome?'Listo. Terminar de editar Inicio':'Editar Inicio. Quitar o agregar elementos'} style={[styles.editButton,editHome&&styles.doneButton,selectedItem==='edit-home'&&styles.homeButtonSelected]} onPress={()=>twoTap('edit-home',editHome?'Listo':'Editar Inicio',()=>{setEditHome(v=>!v);if(voice)say(editHome?'Listo. Inicio quedó como lo dejaste.':'Editar Inicio. Toca Quitar en lo que no quieras ver, o Agregar aplicación para poner algo nuevo.');})}>
      <Text style={[styles.editButtonText,editHome&&{color:'#FFFFFF'}]}>{editHome?'✓ LISTO':'✏️ EDITAR INICIO'}</Text>
     </TouchableOpacity>
    </View>
    {visibleApps.length===0&&extraHomeApps.length===0?<Text style={styles.emptyHome}>Inicio está vacío. Toca «EDITAR INICIO» y luego «＋ AGREGAR APLICACIÓN» para poner tus botones, o abre «APLICACIONES» para ver todo.</Text>:null}
<PagedScreen style={{height:Math.max(360,Math.min(640,Dimensions.get('window').height-430))}} columns={2} gap={12} itemHeight={editHome?230:170} resetKey={editHome?'edit':'home'} onSpeak={t=>{if(voice)say(t);}} items={[...homeOrder.map(name=>APPS.find(a=>a[0]===name)).filter((a):a is string[]=>!!a&&visibleApps.includes(a[0])).map(a=>({kind:'builtin' as const,name:a[0],glyph:a[1]})),...extraHomeApps.map(pkg=>({kind:'extra' as const,name:pkg,glyph:'▣'}))]} keyExtractor={it=>it.kind+':'+it.name} renderItem={(it,i)=>it.kind==='builtin'?tile(it.name,it.glyph,i,true):(()=>{const a=apps.find(x=>x.packageName===it.name);if(!a)return <View/>;const label=appAliases[it.name]||a.label;return <SoftAppCard label={label} glyph="▣" selected={selectedItem==='extra:'+it.name} editing={editHome} removeSelected={selectedItem==='remove-extra:'+it.name} onRemove={()=>twoTap('remove-extra:'+it.name,'Quitar '+label+' de Inicio',()=>{setExtraHomeApps(old=>old.filter(x=>x!==it.name));if(voice)say(label+' se quitó de Inicio. Puedes volver a agregarlo con Agregar aplicación.');})} iconName={iconOverrides[it.name]} icon={a.icon?'data:image/png;base64,'+a.icon:undefined} color="#315D86" onPress={()=>twoTap('extra:'+it.name,label,()=>{if(Launcher?.speakAndOpenApp)void Launcher.speakAndOpenApp(label,it.name).catch(()=>openPackages([it.name]));else void openPackages([it.name]);})}/>;})()} />
    <TouchableOpacity style={[styles.refresh,{backgroundColor:'#315D86',minHeight:58,justifyContent:'center'}]} onPress={()=>twoTap('quick-panel',quickPanelVisible?'Cerrar controles rápidos':'Controles rápidos',()=>setQuickPanelVisible(v=>!v))}>
     <Text style={styles.white}>⚡  CONTROLES RÁPIDOS {quickPanelVisible?'▲':'▼'}</Text>
    </TouchableOpacity>{quickPanelVisible?<QuickControls torchOn={torchOn} onAction={(id,label)=>twoTap('quick:'+id,label,()=>{if(id==='flash')void toggleTorch();else if(id==='volume')void Launcher?.setMusicVolumeMax?.().then(()=>setVolumeLow(false));else void Launcher?.openSystemPanel?.(id);})}/>:null}
    <Text style={[styles.section,{color:fg}]}>ENLACES RÁPIDOS</Text>{consultPhone.trim()||consultUrl.trim()?<TouchableOpacity style={[styles.card,{backgroundColor:card}]} onPress={()=>twoTap('consult-service','Abrir servicio de consulta',()=>{const target=consultUrl.trim()||`tel:${consultPhone.replace(/[^+0-9]/g,'')}`;Linking.openURL(target).catch(()=>Alert.alert('Servicio de consulta','No se pudo abrir el contacto configurado.'));})}><Text style={{color:fg,fontSize:font,fontWeight:'900'}}>{consultName.trim()||'SERVICIO DE CONSULTA'}  ↗</Text><Text style={{color:muted}}>{consultPhone}</Text></TouchableOpacity>:null}{quickLinks.map((url,i)=>url.trim()?<TouchableOpacity key={i} style={[styles.card,{backgroundColor:card}]} onPress={()=>twoTap('quick-link:'+i,'Abrir enlace rápido '+(i+1),()=>Linking.openURL(url.trim()).catch(()=>Alert.alert('Enlace','No se pudo abrir este enlace.')))}><Text style={{color:fg,fontSize:font,fontWeight:'800'}}>ENLACE {i+1}  ↗</Text><Text style={{color:muted}} numberOfLines={1}>{url}</Text></TouchableOpacity>:null)}
   </ScrollView>
   <ScrollView nestedScrollEnabled style={{width}} contentContainerStyle={{padding:12,flexGrow:1}}>
    {menuHeader(1)}
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Volver a Inicio" onPress={()=>twoTap('swipe-home','Inicio',()=>go(0))} style={styles.swipeHint}>
     <Text style={styles.swipeHintText}>Desliza a la derecha · Inicio</Text>
     <View style={styles.pagerDots}><View style={styles.pagerDot}/><View style={[styles.pagerDot,styles.pagerDotActive]}/><Text style={styles.pagerText}>2 de 2</Text></View>
    </TouchableOpacity>
    <View style={styles.row}>
     <TouchableOpacity style={[styles.action,{backgroundColor:contactsTab==='all'?'#16834A':'#687582'}]} onPress={()=>twoTap('contacts-all','Todos los contactos',()=>setContactsTab('all'))}><Text style={styles.white}>TODOS</Text></TouchableOpacity>
     <TouchableOpacity style={[styles.action,{backgroundColor:contactsTab==='emergency'?'#16834A':'#687582'}]} onPress={()=>twoTap('contacts-emergency','Contactos de emergencia',()=>setContactsTab('emergency'))}><Text style={styles.white}>EMERGENCIA</Text></TouchableOpacity>
    </View>
    {contactsTab==='all'?<View style={{height:Math.max(440,Dimensions.get('window').height-340)}}><FullContacts contacts={contacts} loading={contactsLoading} error={contactsError} onReload={()=>void loadContacts(true)} onCall={callContact} onAddEmergency={addToEmergency} onAddNew={addNewContact} onOpenContact={openContactDetail} fontSize={font} onSelectTap={twoTap} selectedItem={selectedItem} onSpeak={s=>{if(voice)say(s);}}/></View>:<>
    <EmergencyContacts slots={emergencySlots} contacts={contacts} contactsLoading={contactsLoading} contactsError={contactsError} fontSize={font} contrast={contrast} selectedItem={selectedItem} onSelectTap={twoTap} onSpeak={t=>{if(voice)say(t);}} onExecute={openEmergencyAction} onSaveSlot={(index,slot)=>setEmergencySlots(old=>old.map((v,i)=>i===index?slot:v))} onPickSystemContact={pickSystemContact} onEnsureContacts={ensureContacts} onReloadContacts={()=>void loadContacts(true)} onViewContact={contact=>{setDetailContact(contact);setRelationshipDraft(contactRelationships[contact.id]||'');}}/>
    <TouchableOpacity style={[styles.refresh,{marginTop:12}]} onPress={()=>twoTap('refresh-contacts','Actualizar agenda de contactos',()=>void loadContacts(true))}><Text style={styles.white}>ACTUALIZAR AGENDA</Text></TouchableOpacity></>}
   </ScrollView>
   <ScrollView nestedScrollEnabled style={{width}} contentContainerStyle={{padding:16}}>{menuHeader(2)}
    <TouchableOpacity style={[styles.refresh,{backgroundColor:'#245C91'}]} onPress={()=>twoTap('notif-access','Activar acceso a notificaciones',grantNotifAccess)}><Text style={styles.white}>{notifAccess?'ADMINISTRAR PERMISO DE NOTIFICACIONES':'ACTIVAR NOTIFICACIONES'}</Text></TouchableOpacity>
    {!notifAccess?<View style={[styles.card,{backgroundColor:card}]}><Text style={{color:fg,fontWeight:'800',fontSize:Math.max(16,font-6)}}>Para ver aquí tus mensajes, activa el acceso a notificaciones de FerOs abues.</Text><Text style={{color:muted,marginTop:8}}>Si Android indica “Ajuste restringido”, abre Información de la app, pulsa ⋮ y elige “Permitir ajustes restringidos”.</Text><TouchableOpacity style={[styles.refresh,{marginTop:12}]} onPress={()=>twoTap('notif-access','Activar acceso a notificaciones',grantNotifAccess)}><Text style={styles.white}>ACTIVAR ACCESO A NOTIFICACIONES</Text></TouchableOpacity><TouchableOpacity style={[styles.refresh,{backgroundColor:'#245C91',marginBottom:0}]} onPress={()=>twoTap('app-settings','Abrir información de la aplicación',()=>{Launcher?.openAppSettings().catch(()=>{});})}><Text style={styles.white}>INFORMACIÓN DE LA APP</Text></TouchableOpacity></View>:null}
    <View style={[styles.card,{backgroundColor:card}]}>{notes.length?<PagedScreen style={{height:Math.max(320,Math.min(560,Dimensions.get('window').height-420))}} itemHeight={110} gap={10} onSpeak={t=>{if(voice)say(t);}} items={notes} keyExtractor={n=>n.key} renderItem={n=>noteRow(n)} />:<Text style={{color:fg}}>{notifAccess?'No hay notificaciones recientes.':'Activa el acceso en Android para consultar tus notificaciones.'}</Text>}</View>
    {notes.length?<TouchableOpacity onPress={()=>twoTap('clear-notes','Borrar historial de notificaciones',()=>Alert.alert('Borrar historial','¿Deseas borrar las notificaciones guardadas?', [{text:'CANCELAR',style:'cancel'},{text:'BORRAR',style:'destructive',onPress:clearNotes}]))}><Text style={{color:'#C0392B',textAlign:'center',fontWeight:'900',marginVertical:12}}>BORRAR HISTORIAL</Text></TouchableOpacity>:null}
    <Text style={[styles.section,{color:fg}]}>BANDEJA UNIFICADA · SMS Y WHATSAPP</Text><Text style={{color:muted,marginBottom:8}}>Mensajes recientes ordenados por fecha. FerOs no envía respuestas automáticamente: toca un mensaje para abrir su aplicación.</Text>{!smsPermission?<TouchableOpacity style={[styles.refresh,{backgroundColor:'#315D86'}]} onPress={()=>twoTap('sms-permission','Activar recepción de SMS',async()=>{try{const result=await PermissionsAndroid.requestMultiple([PermissionsAndroid.PERMISSIONS.RECEIVE_SMS,PermissionsAndroid.PERMISSIONS.READ_SMS]);const granted=result[PermissionsAndroid.PERMISSIONS.RECEIVE_SMS]===PermissionsAndroid.RESULTS.GRANTED;setSmsPermission(granted);if(granted)setSmsMessages(await Launcher?.getStoredSmsMessages?.()||[]);}catch{Alert.alert('SMS','No se pudo solicitar el permiso.');}})}><Text style={styles.white}>ACTIVAR RECEPCIÓN DE SMS</Text></TouchableOpacity>:null}<UnifiedInbox messages={unifiedMessages} foreground={fg} muted={muted} fontSize={font} onRead={say} onOpen={message=>twoTap('unified:'+message.id,'Abrir '+message.source+' de '+message.sender,()=>{if(message.source==='WHATSAPP')void openWhatsApp();else Linking.openURL('sms:'+message.sender).catch(()=>Alert.alert('SMS','No se pudo abrir Mensajes.'));})}/>
    <TouchableOpacity style={[styles.refresh,{backgroundColor:'#16834A'}]} onPress={()=>twoTap('open-whatsapp','Abrir WhatsApp',()=>{void openWhatsApp();})}><Text style={styles.white}>ABRIR WHATSAPP</Text></TouchableOpacity>
   </ScrollView>
   <ScrollView nestedScrollEnabled style={{width}} contentContainerStyle={{padding:16}}>
    {menuHeader(3)}
    <TextInput value={channelSearch} onChangeText={setChannelSearch} placeholder="Nombre del canal que quieres buscar" style={styles.input}/><TouchableOpacity style={[styles.refresh,{backgroundColor:'#245C91'}]} onPress={()=>twoTap('youtube-search','Buscar canal en YouTube',openYouTubeSearch)}><Text style={styles.white}>BUSCAR CANAL EN YOUTUBE</Text></TouchableOpacity>
    <Text style={{color:muted,marginBottom:14}}>Busca el nombre del canal en YouTube y abre sus resultados para elegirlo. Después copia el enlace del canal y pégalo para mostrar sus tres videos más recientes.</Text>
    {channels.map((url,i)=>{
     const feed=feeds[i];
     const videos=feed?.videos?.slice(0,VIDEOS_PER_CHANNEL)||[];
     return url.trim()?(
      <View key={i} style={[styles.channel,{backgroundColor:card}]}>
       <View style={styles.channelHead}>
        <View style={{flex:1}}>
         <Text style={[styles.channelTitle,{color:fg}]}>{feed?.channelTitle||`CANAL ${i+1}`}</Text>
         <Text style={{color:muted,fontSize:11}} numberOfLines={1}>{url}</Text>
        </View>
        <TouchableOpacity style={styles.edit} onPress={()=>twoTap('edit-channel:'+i,'Editar canal '+(i+1),()=>{setEdit(i);setDraft(url);})}>
         <Text style={styles.white}>EDITAR</Text>
        </TouchableOpacity>
       </View>
       {videos.length>0?videos.map((v,j)=>(
        <TouchableOpacity key={v.videoId} style={styles.video} onPress={()=>twoTap('video:'+v.videoId,'Abrir video '+v.title,()=>openVideo(v.videoId))}>
         <Image source={{uri:v.thumbnail}} style={styles.thumb}/>
         <View style={{flex:1}}>
          <Text style={{color:fg,fontWeight:'900'}} numberOfLines={2}>{v.title}</Text>
          <Text style={{color:muted,fontSize:11}}>{j===0?'MÁS RECIENTE':`ANTERIOR ${j}`} · {new Date(v.publishedAt).toLocaleDateString('es-MX')}</Text>
         </View>
         <Text style={{color:'#D52B2B',fontSize:25}}>▶</Text>
        </TouchableOpacity>
       )):<Text style={{color:muted,marginTop:12}}>{busy?'Cargando los tres videos…':feedErrors[i]||'No hay videos disponibles. Comprueba el enlace y la conexión.'}</Text>}
      </View>
     ):(
      <TouchableOpacity key={i} style={[styles.plusCard,{backgroundColor:card}]} onPress={()=>twoTap('youtube-add:'+i,'Agregar canal de YouTube '+(i+1),()=>{setEdit(i);setDraft('');})}>
       <Text style={styles.plus}>＋</Text>
       <Text style={[styles.channelTitle,{color:fg}]}>AGREGAR CANAL {i+1}</Text>
       <Text style={{color:muted}}>Pulsa ＋ para elegir el canal encontrado y pegar su enlace</Text>
      </TouchableOpacity>
     );
    })}
    {busy?<ActivityIndicator size="large" color="#D52B2B"/>:null}
    <TouchableOpacity style={styles.refresh} onPress={()=>twoTap('refresh-videos','Actualizar videos',refresh)}><Text style={styles.white}>ACTUALIZAR VIDEOS</Text></TouchableOpacity>
   </ScrollView>
   <ScrollView nestedScrollEnabled style={{width}} contentContainerStyle={{padding:16}}>
    {menuHeader(4)}
    <View style={[styles.card,{backgroundColor:card,borderWidth:2,borderColor:'#16834A'}]}>
     <Text style={[styles.channelTitle,{color:fg,fontSize:font-2}]}>Pantalla de llamadas simplificada</Text>
     <Text style={{color:muted,marginVertical:8}}>Botones grandes Contestar / Colgar. Estado: {dialerRole?'Activada':'Pendiente'}.</Text>
     <Text style={{color:muted,marginBottom:10}}>Pulsa Activar y, cuando Android muestre la ventana del sistema, selecciona “FerOs abues” y confirma “Establecer como predeterminada”. Puedes volver a cambiarlo desde Ajustes del teléfono.</Text>
     <TouchableOpacity style={[styles.refresh,{backgroundColor:'#16834A',minHeight:60,justifyContent:'center'}]} onPress={()=>twoTap('default-dialer','Activar pantalla de llamadas',async()=>{try{await Launcher?.requestDefaultDialerRole?.();setTimeout(()=>{Launcher?.isDefaultDialer?.().then(setDialerRole).catch(()=>{});},900);}catch{Alert.alert('Teléfono predeterminado','No se pudo abrir la solicitud de Android.');}})}><Text style={styles.white}>{dialerRole?'TELÉFONO PREDETERMINADO ACTIVADO':'ACTIVAR PANTALLA DE LLAMADAS'}</Text></TouchableOpacity>
    </View>
    <View style={[styles.card,{backgroundColor:card}]}>
     <Text style={[styles.channelTitle,{color:fg,fontSize:font-2}]}>Conexión segura de YouTube</Text>
     <Text style={{color:muted,marginVertical:8,fontSize:font-5}}>Estos datos solo conectan la pantalla 4 con la función de Supabase. La clave secreta YOUTUBE_API_KEY permanece en Supabase y nunca se introduce en el teléfono.</Text>
     <TextInput value={endpoint} onChangeText={setEndpoint} placeholder="URL de Supabase Edge Function" autoCapitalize="none" style={styles.input}/>
     <TextInput value={anon} onChangeText={setAnon} placeholder="Clave pública anon / publishable" autoCapitalize="none" style={styles.input}/>
     <TouchableOpacity style={styles.refresh} onPress={()=>twoTap('test-youtube-connection','Probar conexión de YouTube',refresh)}><Text style={styles.white}>PROBAR CONEXIÓN</Text></TouchableOpacity>
    </View>
    <View style={[styles.card,{backgroundColor:card}]}>
     <Text style={[styles.channelTitle,{color:fg,fontSize:font-2}]}>Cuatro enlaces editables</Text>
     <Text style={{color:muted,marginVertical:8}}>Agrega direcciones web que aparecerán como accesos rápidos en Inicio.</Text>
     {quickLinks.map((url,i)=><TextInput key={i} value={url} onChangeText={value=>setQuickLinks(old=>old.map((v,j)=>j===i?value:v))} placeholder={`Enlace ${i+1} · https://...`} autoCapitalize="none" keyboardType="url" style={styles.input}/>)}
    </View>
    <View style={[styles.card,{backgroundColor:card}]}>
     <Text style={[styles.channelTitle,{color:fg,fontSize:font-2}]}>Servicio de consulta</Text>
     <Text style={{color:muted,marginVertical:8}}>Configura el nombre y los datos de contacto del servicio de consulta.</Text>
     <TextInput value={consultName} onChangeText={setConsultName} placeholder="Nombre del servicio" style={styles.input}/>
     <TextInput value={consultPhone} onChangeText={setConsultPhone} placeholder="Teléfono de contacto" keyboardType="phone-pad" style={styles.input}/>
     <TextInput value={consultUrl} onChangeText={setConsultUrl} placeholder="Enlace web o WhatsApp (https://...)" autoCapitalize="none" keyboardType="url" style={styles.input}/>
     {consultPhone.trim()||consultUrl.trim()?<TouchableOpacity style={styles.refresh} onPress={()=>twoTap('settings-consult','Abrir servicio de consulta',()=>{const target=consultUrl.trim()||`tel:${consultPhone.replace(/[^+0-9]/g,'')}`;Linking.openURL(target).catch(()=>Alert.alert('Servicio de consulta','No se pudo abrir el contacto configurado.'));})}><Text style={styles.white}>ABRIR SERVICIO DE CONSULTA</Text></TouchableOpacity>:null}
    </View>
    <View style={[styles.card,{backgroundColor:card}]}>
     <Text style={[styles.channelTitle,{color:fg,fontSize:font-2}]}>Aplicaciones y orden de Inicio</Text>
     <Text style={{color:muted,marginVertical:8}}>Activa los accesos y usa las flechas para cambiar su posición en la pantalla principal.</Text>
     {homeOrder.map(name=><View key={name} style={styles.row}><Text style={{color:fg,fontSize:font-4,flex:1}}>{appAliases['builtin:'+name]||name}</Text><TouchableOpacity style={styles.edit} onPress={()=>twoTap('alias:'+name,'Cambiar nombre de '+name,()=>{setAliasPackage('builtin:'+name);setAliasDraft(appAliases['builtin:'+name]||name);})}><Text style={styles.white}>NOMBRE</Text></TouchableOpacity><TouchableOpacity onPress={()=>twoTap('home-up:'+name,'Mover '+name+' hacia arriba',()=>moveHomeApp(name,-1))}><Text style={styles.adjust}>↑</Text></TouchableOpacity><TouchableOpacity onPress={()=>twoTap('home-down:'+name,'Mover '+name+' hacia abajo',()=>moveHomeApp(name,1))}><Text style={styles.adjust}>↓</Text></TouchableOpacity><Switch value={visibleApps.includes(name)} onValueChange={enabled=>{if(voice)say((enabled?'Mostrar ':'Ocultar ')+name+' en Inicio');setVisibleApps(old=>enabled?[...old,name]:old.filter(x=>x!==name));}}/></View>)}
     <TouchableOpacity style={[styles.refresh,{backgroundColor:'#245C91'}]} onPress={()=>twoTap('add-home-app','Agregar aplicación a Inicio',()=>{Launcher?.getInstalledApps().then(setApps).catch(()=>{});setHomePicker(true);})}><Text style={styles.white}>＋ AGREGAR APLICACIÓN A INICIO</Text></TouchableOpacity>
     {extraHomeApps.map((pkg,index)=><View key={pkg} style={styles.row}><Text style={{color:fg,flex:1}}>{apps.find(x=>x.packageName===pkg)?.label||pkg}</Text><TouchableOpacity onPress={()=>twoTap('extra-up:'+pkg,'Mover '+(apps.find(x=>x.packageName===pkg)?.label||pkg)+' hacia arriba',()=>setExtraHomeApps(old=>{const next=[...old];if(index>0)[next[index-1],next[index]]=[next[index],next[index-1]];return next;}))}><Text style={styles.adjust}>↑</Text></TouchableOpacity><TouchableOpacity onPress={()=>twoTap('extra-down:'+pkg,'Mover '+(apps.find(x=>x.packageName===pkg)?.label||pkg)+' hacia abajo',()=>setExtraHomeApps(old=>{const next=[...old];if(index<next.length-1)[next[index+1],next[index]]=[next[index],next[index+1]];return next;}))}><Text style={styles.adjust}>↓</Text></TouchableOpacity><TouchableOpacity onPress={()=>twoTap('extra-remove:'+pkg,'Quitar '+(apps.find(x=>x.packageName===pkg)?.label||pkg)+' de Inicio',()=>setExtraHomeApps(old=>old.filter(x=>x!==pkg)))}><Text style={{color:'#C0392B',fontWeight:'900'}}>QUITAR</Text></TouchableOpacity></View>)}
    </View>
    <View style={[styles.card,{backgroundColor:card}]}>
     <Text style={[styles.channelTitle,{color:fg,fontSize:font-2}]}>Aplicaciones de los botones</Text>
     <Text style={{color:muted,marginVertical:8}}>Elige qué aplicación instalada abre cada botón. En “Automática” se usa la aplicación predeterminada del teléfono.</Text>
     {ASSIGNABLE.map(name=>{const a=apps.find(x=>x.packageName===appMap[name]);return <View key={name} style={styles.row}><View style={{flex:1}}><Text style={{color:fg,fontSize:font-4,fontWeight:'900'}}>{name}</Text><Text style={{color:muted,fontSize:13}} numberOfLines={1}>{a?a.label:appMap[name]?appMap[name]:'Automática'}</Text></View><TouchableOpacity style={styles.edit} onPress={()=>twoTap('assign-app:'+name,'Elegir aplicación para '+name,()=>{setAppSearch('');setPickFor(name);})}><Text style={styles.white}>ELEGIR</Text></TouchableOpacity></View>;})}
    </View>
    <View style={[styles.card,{backgroundColor:card}]}>
     <Text style={[styles.channelTitle,{color:fg,fontSize:font-2}]}>Tamaño de letra</Text>
     <View style={styles.row}><TouchableOpacity onPress={()=>twoTap('font-down','Reducir tamaño de letra',()=>setFont(Math.max(24,font-2)))}><Text style={styles.adjust}>A−</Text></TouchableOpacity><Text style={{color:fg,fontSize:font}}>{font}</Text><TouchableOpacity onPress={()=>twoTap('font-up','Aumentar tamaño de letra',()=>setFont(Math.min(48,font+2)))}><Text style={styles.adjust}>A+</Text></TouchableOpacity></View>
    </View>
    <View style={[styles.card,{backgroundColor:card}]}>
     <Text style={[styles.channelTitle,{color:fg,fontSize:font-2}]}>Personalizar Inicio</Text>
     <Text style={{color:muted,marginVertical:8}}>Selecciona las aplicaciones visibles y personaliza sus nombres para que sean fáciles de recordar.</Text>
     <TouchableOpacity style={[styles.refresh,{backgroundColor:'#245C91'}]} onPress={()=>twoTap('manage-apps','Administrar aplicaciones y nombres',()=>{setAppSearch('');setAllAppsVisible(true);})}><Text style={styles.white}>ADMINISTRAR APLICACIONES Y ALIASES</Text></TouchableOpacity>
     <TouchableOpacity style={[styles.refresh,{backgroundColor:'#16834A'}]} onPress={()=>twoTap('export-backup','Exportar configuración',()=>{void Share.share({title:'Respaldo FerOs abues',message:JSON.stringify({version:1,channels,endpoint,anon,font,contrast,voice,singleTap,quickLinks,consultName,consultPhone,consultUrl,visibleApps,appMap,extraHomeApps,homeOrder,emergencySlots,tileSizes,highBrightness,appAliases,appColors,contactRelationships,ringtoneProtection,autoSpeaker,iconOverrides},null,2)}).catch(()=>Alert.alert('Respaldo','No se pudo compartir el respaldo.'));})}><Text style={styles.white}>EXPORTAR CONFIGURACIÓN JSON</Text></TouchableOpacity>
     <TouchableOpacity style={[styles.refresh,{backgroundColor:'#245C91'}]} onPress={()=>twoTap('import-open','Importar configuración',()=>{setImportJson('');setImportVisible(true);})}><Text style={styles.white}>IMPORTAR CONFIGURACIÓN JSON</Text></TouchableOpacity>
     <TouchableOpacity style={[styles.refresh,{backgroundColor:'#C0392B',marginBottom:0}]} onPress={()=>twoTap('reset-settings','Restablecer ajustes',resetSettings)}><Text style={styles.white}>RESTABLECER AJUSTES</Text></TouchableOpacity>
    </View>
    <View style={[styles.card,{backgroundColor:card}]}>
     <View style={styles.row}><Text style={[styles.channelTitle,{color:fg,flex:1,fontSize:font-2}]}>Protector de volumen del timbre</Text><Switch value={ringtoneProtection} onValueChange={async enabled=>{if(voice)say(enabled?'Activar protector de volumen del timbre':'Desactivar protector de volumen del timbre');setRingtoneProtection(enabled);try{await Launcher?.setRingtoneProtection?.(enabled);if(voice)say(enabled?'Protector de timbre activado':'Protector de timbre desactivado');}catch{setRingtoneProtection(!enabled);Alert.alert('Protector de timbre','No se pudo guardar el ajuste.');}}}/></View>
     <Text style={{color:muted,fontSize:14}}>Al entrar una llamada de un contacto de emergencia guardado con parentesco, sube temporalmente el timbre al máximo y restaura el nivel anterior al terminar. Requiere que FerOs sea la app de llamadas predeterminada.</Text>
     <View style={styles.row}><Text style={[styles.channelTitle,{color:fg,flex:1,fontSize:font-2}]}>Activar altavoz automáticamente al contestar</Text><Switch value={autoSpeaker} onValueChange={async enabled=>{if(voice)say(enabled?'Activar altavoz automático al contestar':'Desactivar altavoz automático al contestar');setAutoSpeaker(enabled);try{await Launcher?.setAutoSpeakerEnabled?.(enabled);if(voice)say(enabled?'Altavoz automático activado':'Altavoz automático desactivado');}catch{setAutoSpeaker(!enabled);}}}/></View>
     <View style={styles.row}><Text style={[styles.channelTitle,{color:fg,flex:1,fontSize:font-2}]}>Leer nombres en voz alta</Text><Switch value={voice} onValueChange={enabled=>{say(enabled?'Activar lectura en voz alta':'Desactivar lectura en voz alta');setVoice(enabled);}}/></View>
     <Text style={{color:muted,marginVertical:8}}>Al tocar un botón, FerOs primero dice su nombre en voz alta y luego lo abre. Solo lo que borra o quita algo pide tocar otra vez para confirmar.</Text>
     <View style={styles.row}><Text style={[styles.channelTitle,{color:fg,flex:1,fontSize:font-2}]}>Volumen multimedia {volumeLow?'bajo':'correcto'}</Text><TouchableOpacity style={styles.edit} onPress={()=>twoTap('volume-max','Subir volumen al máximo',async()=>{try{await Launcher?.setMusicVolumeMax?.();setVolumeLow(false);}catch{Alert.alert('Volumen','No se pudo cambiar el volumen.');}})}><Text style={styles.white}>SUBIR AL MÁXIMO</Text></TouchableOpacity></View>
     <View style={styles.row}><Text style={[styles.channelTitle,{color:fg,flex:1,fontSize:font-2}]}>Brillo alto</Text><Switch value={highBrightness} onValueChange={async (enabled:boolean)=>{if(voice)say(enabled?'Activar brillo alto':'Desactivar brillo alto');setHighBrightness(enabled);try{await Launcher?.setHighBrightness?.(enabled);if(voice)say(enabled?'Brillo alto activado':'Brillo alto desactivado');}catch{setHighBrightness(!enabled);Alert.alert('Brillo alto','No se pudo cambiar el brillo de la pantalla.');}}}/></View>
     <Text style={{color:muted,fontSize:14}}>Sube el brillo de la pantalla al máximo mientras usas FerOs, para leer mejor. Al apagarlo vuelve el brillo normal del teléfono.</Text>
     <View style={styles.row}><Text style={[styles.channelTitle,{color:fg,flex:1,fontSize:font-2}]}>Alto contraste</Text><Switch value={contrast} onValueChange={enabled=>{if(voice)say(enabled?'Activar alto contraste':'Desactivar alto contraste');setContrast(enabled);}}/></View>
    </View>
   </ScrollView>
   <ScrollView nestedScrollEnabled style={{width}} contentContainerStyle={{padding:16}}>
    {menuHeader(5)}
    <Text style={{color:muted,marginBottom:12}}>Aquí se conservan las conversaciones detectadas en las notificaciones, incluso después de leerlas o descartarlas del panel de Android.</Text>
    <TouchableOpacity style={[styles.refresh,{backgroundColor:'#16834A'}]} onPress={()=>twoTap('open-whatsapp','Abrir WhatsApp',()=>{void openWhatsApp();})}><Text style={styles.white}>ABRIR WHATSAPP</Text></TouchableOpacity>
    {whatsappNotes.length?<PagedScreen style={{height:Math.max(320,Math.min(560,Dimensions.get('window').height-420))}} itemHeight={110} gap={10} onSpeak={t=>{if(voice)say(t);}} items={whatsappNotes} keyExtractor={n=>n.key} renderItem={n=>noteRow(n)} />:<View style={[styles.card,{backgroundColor:card}]}><Text style={{color:fg}}>Todavía no hay conversaciones registradas. Activa el acceso a notificaciones en la pestaña NOTIFICACIONES y WhatsApp irá guardando los avisos de tus chats.</Text></View>}
   </ScrollView>
  </ScrollView>
  <View style={[styles.nav,{height:54+insets.bottom,paddingBottom:insets.bottom}]}>{['INICIO','CONTACTOS','NOTIFICACIONES','VIDEOS','AJUSTES','WHATSAPP'].map((n,i)=><TouchableOpacity key={n} onPress={()=>twoTap('tab:'+i,'Pestaña '+n,()=>go(i))}><Text style={[styles.navText,{color:fg,fontSize:14}]}>{n}</Text></TouchableOpacity>)}</View>
  <Modal visible={talkVisible} animationType="slide" onRequestClose={()=>setTalkVisible(false)}><TalkToFerOs onClose={()=>setTalkVisible(false)} onSpeak={say} onCommand={handleVoiceCommand} onCallNumber={phone=>{setTalkVisible(false);void callContact(phone);}} emergencyContact={(()=>{const slot=emergencySlots.find(x=>x&&x.contact.phoneNumbers[0]);return slot?{name:slot.contact.name,phone:slot.contact.phoneNumbers[0]}:null;})()} fontSize={font} contrast={contrast}/></Modal>
  <Modal visible={detailContact!==null} transparent animationType="slide" onRequestClose={()=>setDetailContact(null)}><View style={styles.backdrop}><View style={[styles.modal,{backgroundColor:card}]}><Text style={[styles.title,{color:fg,fontSize:25}]}>FICHA DEL CONTACTO</Text>{detailContact?.photoUri?<Image source={{uri:detailContact.photoUri}} style={{width:116,height:116,borderRadius:58,alignSelf:'center',marginVertical:12}}/>:<View style={[styles.contactAvatar,{width:116,height:116,borderRadius:58,alignSelf:'center',marginVertical:12}]}><Text style={{fontSize:48,color:'#FFF',fontWeight:'900'}}>{detailContact?.name?.[0]||'?'}</Text></View>}<Text style={{color:fg,fontSize:25,fontWeight:'900',textAlign:'center'}}>{detailContact?.name}</Text><Text style={{color:muted,fontSize:18,textAlign:'center',marginTop:6}}>{detailContact?.phoneNumbers?.[0]||'Sin teléfono'}</Text><Text style={{color:fg,fontWeight:'900',marginTop:16}}>RELACIÓN / PARENTESCO</Text><TextInput value={relationshipDraft} onChangeText={setRelationshipDraft} placeholder="Ej. Hija, hijo, vecina, médico" style={styles.input}/><View style={styles.row}><TouchableOpacity style={[styles.action,{backgroundColor:'#16834A'}]} onPress={()=>twoTap('detail-save','Guardar parentesco',()=>{if(detailContact){setContactRelationships(old=>({...old,[detailContact.id]:relationshipDraft.trim()}));void Launcher?.saveContactRelationship?.(detailContact.phoneNumbers[0]||'',relationshipDraft.trim());}setDetailContact(null);})}><Text style={styles.white}>GUARDAR</Text></TouchableOpacity><TouchableOpacity style={[styles.action,{backgroundColor:'#687582'}]} onPress={()=>{if(voice)say('Cerrar');setDetailContact(null);}}><Text style={styles.white}>CERRAR</Text></TouchableOpacity></View><View style={styles.row}><TouchableOpacity style={styles.action} onPress={()=>twoTap('detail-call','Llamar a '+(detailContact?.name||'contacto'),()=>{const n=detailContact?.phoneNumbers[0];if(n)void callContact(n);})}><Text style={styles.white}>☎ LLAMAR</Text></TouchableOpacity><TouchableOpacity style={styles.action} onPress={()=>twoTap('detail-sms','Mensaje SMS a '+(detailContact?.name||'contacto'),()=>{const n=detailContact?.phoneNumbers[0];if(n)Linking.openURL('sms:'+n).catch(()=>Alert.alert('Mensajes','No se pudo abrir la aplicación de mensajes.'));})}><Text style={styles.white}>✉ SMS</Text></TouchableOpacity></View><TouchableOpacity style={[styles.refresh,{backgroundColor:'#16834A'}]} onPress={()=>twoTap('detail-wa','WhatsApp de '+(detailContact?.name||'contacto'),()=>{const n=detailContact?.phoneNumbers[0];if(n){const digits=n.replace(/\D/g,'');Linking.openURL('https://wa.me/'+(digits.length===10?'52':'')+digits).catch(()=>Alert.alert('WhatsApp','No se pudo abrir el chat.'));}})}><Text style={styles.white}>WHATSAPP · CHAT / LLAMADA DE VIDEO</Text></TouchableOpacity><Text style={{color:muted,fontSize:13}}>La llamada de video se inicia desde el botón de cámara dentro de WhatsApp.</Text></View></View></Modal>
  <Modal visible={homePicker} transparent animationType="slide" onRequestClose={()=>setHomePicker(false)}><View style={styles.backdrop}><View style={[styles.modal,{backgroundColor:card,maxHeight:'88%'}]}><Text style={[styles.title,{color:fg,fontSize:22}]}>AGREGAR A INICIO</Text><TextInput value={appSearch} onChangeText={setAppSearch} placeholder="Buscar por nombre" style={styles.input}/><ScrollView style={{marginTop:8}}><Text style={{color:fg,fontSize:18,fontWeight:'900',marginVertical:10}}>FUNCIONES DE FEROS</Text>{APPS.filter(a=>!visibleApps.includes(a[0])&&(!appSearch.trim()||(appAliases['builtin:'+a[0]]||a[0]).toLocaleLowerCase('es-MX').includes(appSearch.trim().toLocaleLowerCase('es-MX')))).map(a=>{const label=appAliases['builtin:'+a[0]]||a[0];return <TouchableOpacity key={'builtin:'+a[0]} style={styles.appRow} onPress={()=>twoTap('home-picker-builtin:'+a[0],'Agregar '+label+' a Inicio',()=>{setVisibleApps(old=>old.includes(a[0])?old:[...old,a[0]]);setHomePicker(false);setAppSearch('');if(voice)say(label+' se agregó a Inicio.');})}><FerIcon name={iconOverrides['builtin:'+a[0]]||iconFor(a[0])} size={44}/><Text style={{color:fg,fontSize:18,fontWeight:'800',flex:1}}>{label}</Text><Text style={{color:'#16834A',fontWeight:'900'}}>AGREGAR</Text></TouchableOpacity>;})}{APPS.every(a=>visibleApps.includes(a[0]))?<Text style={{color:muted,marginBottom:8}}>Todas las funciones de FerOs ya están en Inicio.</Text>:null}<Text style={{color:fg,fontSize:18,fontWeight:'900',marginVertical:10}}>APLICACIONES INSTALADAS</Text>{apps.filter(a=>!extraHomeApps.includes(a.packageName)&&(!appSearch.trim()||a.label.toLocaleLowerCase('es-MX').includes(appSearch.trim().toLocaleLowerCase('es-MX')))).map(a=><TouchableOpacity key={a.packageName} style={styles.appRow} onPress={()=>twoTap('home-picker:'+a.packageName,'Agregar '+a.label+' a Inicio',()=>{setExtraHomeApps(old=>old.includes(a.packageName)?old:[...old,a.packageName]);setHomePicker(false);setAppSearch('');if(voice)say(a.label+' se agregó a Inicio.');})}>{a.icon?<Image source={{uri:'data:image/png;base64,'+a.icon}} style={styles.appIconSmall}/>:<View style={styles.appIconSmall}/>}<Text style={{color:fg,fontSize:18,fontWeight:'800',flex:1}}>{a.label}</Text><Text style={{color:'#16834A',fontWeight:'900'}}>AGREGAR</Text></TouchableOpacity>)}</ScrollView><TouchableOpacity style={styles.action} onPress={()=>twoTap('close-home-picker','Cerrar selector de aplicaciones',()=>setHomePicker(false))}><Text style={styles.white}>CERRAR</Text></TouchableOpacity></View></View></Modal>
  <Modal visible={edit!==null} transparent animationType="fade" onRequestClose={()=>setEdit(null)}><View style={styles.backdrop}><View style={[styles.modal,{backgroundColor:card}]}><Text style={[styles.title,{color:fg,fontSize:25}]}>ELEGIR CANAL</Text><Text style={{color:muted,marginVertical:10}}>Paso 1: abre YouTube. Paso 2: entra al perfil del canal. Paso 3: toca Compartir y Copiar enlace. Paso 4: vuelve aquí y pega el enlace o @usuario. FerOs conservará esta ventana para que no pierdas la configuración.</Text><TouchableOpacity style={[styles.refresh,{backgroundColor:'#D52B2B'}]} onPress={()=>twoTap('youtube-open-search','Abrir YouTube para elegir canal',()=>{const q=channelSearch.trim()||'canales';Linking.openURL('https://www.youtube.com/results?search_query='+encodeURIComponent(q)).catch(()=>{});})}><Text style={styles.white}>ABRIR YOUTUBE PARA ELEGIR</Text></TouchableOpacity><TextInput value={draft} onChangeText={setDraft} placeholder="Pega el enlace del canal o @usuario" autoCapitalize="none" autoCorrect={false} keyboardType="url" style={styles.input}/><View style={styles.row}><TouchableOpacity style={[styles.action,{backgroundColor:'#687582'}]} onPress={()=>twoTap('close-channel-editor','Cerrar editor de canal',()=>setEdit(null))}><Text style={styles.white}>CANCELAR</Text></TouchableOpacity><TouchableOpacity style={styles.action} onPress={()=>twoTap('save-channel','Guardar canal de YouTube',saveChannel)}><Text style={styles.white}>GUARDAR</Text></TouchableOpacity></View>{edit!==null&&channels[edit]?<TouchableOpacity onPress={()=>twoTap('delete-channel:'+edit,'Eliminar canal '+(edit+1),()=>Alert.alert('Eliminar canal','¿Deseas quitar este canal?', [{text:'CANCELAR',style:'cancel'},{text:'ELIMINAR',style:'destructive',onPress:()=>{setChannels(old=>old.map((v,i)=>i===edit?'':v));setFeeds(old=>{const n={...old};delete n[edit];return n;});setFeedErrors(old=>{const n={...old};delete n[edit];return n;});setEdit(null);}}]))}><Text style={{color:'#C0392B',textAlign:'center',fontWeight:'900',marginTop:16}}>ELIMINAR CANAL</Text></TouchableOpacity>:null}</View></View></Modal>
  <Modal visible={importVisible} transparent animationType="slide" onRequestClose={()=>setImportVisible(false)}><View style={styles.backdrop}><View style={[styles.modal,{backgroundColor:card,maxHeight:'88%'}]}><Text style={[styles.title,{color:fg,fontSize:22}]}>IMPORTAR RESPALDO</Text><Text style={{color:muted}}>Pega aquí el contenido del archivo JSON exportado desde FerOs.</Text><TextInput value={importJson} onChangeText={setImportJson} multiline style={[styles.input,{height:220,textAlignVertical:'top'}]} placeholder='{"version":1,...}'/><View style={styles.row}><TouchableOpacity style={[styles.action,{backgroundColor:'#687582'}]} onPress={()=>{if(voice)say('Cancelar');setImportVisible(false);}}><Text style={styles.white}>CANCELAR</Text></TouchableOpacity><TouchableOpacity style={styles.action} onPress={()=>twoTap('import-backup','Importar respaldo',importBackup)}><Text style={styles.white}>IMPORTAR</Text></TouchableOpacity></View></View></View></Modal>
  <Modal visible={pickFor!==null} transparent animationType="slide" onRequestClose={()=>setPickFor(null)}><View style={styles.backdrop}><View style={[styles.modal,{backgroundColor:card,maxHeight:'88%'}]}><Text style={[styles.title,{color:fg,fontSize:22}]}>ELEGIR APP PARA {pickFor}</Text><TextInput value={appSearch} onChangeText={setAppSearch} placeholder="Buscar aplicación" style={styles.input}/>{apps.length===0?<Text style={{color:muted,marginTop:12}}>No se pudo leer la lista de aplicaciones.</Text>:null}<ScrollView style={{marginTop:8}}>{apps.filter(a=>!appSearch.trim()||a.label.toLocaleLowerCase('es-MX').includes(appSearch.trim().toLocaleLowerCase('es-MX'))).map(a=><TouchableOpacity key={a.packageName} style={styles.appRow} onPress={()=>twoTap('choose-installed:'+a.packageName,'Seleccionar '+a.label,()=>{if(pickFor)setAppMap(old=>({...old,[pickFor]:a.packageName}));setPickFor(null);setAppSearch('');})}>{a.icon?<Image source={{uri:`data:image/png;base64,${a.icon}`}} style={styles.appIconSmall}/>:<View style={styles.appIconSmall}/>}<Text style={{color:fg,fontSize:18,fontWeight:'800',flex:1}} numberOfLines={1}>{a.label}</Text></TouchableOpacity>)}</ScrollView><View style={styles.row}><TouchableOpacity style={[styles.action,{backgroundColor:'#687582'}]} onPress={()=>twoTap('close-app-picker','Cerrar selector de aplicaciones',()=>setPickFor(null))}><Text style={styles.white}>CANCELAR</Text></TouchableOpacity><TouchableOpacity style={styles.action} onPress={()=>twoTap('automatic-app','Usar aplicación automática',()=>{if(pickFor)setAppMap(old=>{const n={...old};delete n[pickFor];return n;});setPickFor(null);})}><Text style={styles.white}>AUTOMÁTICA</Text></TouchableOpacity></View></View></View></Modal>
  <Modal visible={allAppsVisible} transparent animationType="slide" onRequestClose={()=>setAllAppsVisible(false)}><View style={styles.backdrop}><View style={[styles.modal,{backgroundColor:card,maxHeight:'92%'}]}><Text style={[styles.title,{color:fg,fontSize:25}]}>TODAS LAS APLICACIONES</Text><TextInput value={appSearch} onChangeText={setAppSearch} placeholder="Buscar por nombre" style={styles.input}/><ScrollView keyboardShouldPersistTaps="handled"><Text style={{color:fg,fontSize:18,fontWeight:"900",marginVertical:10}}>FUNCIONES DE FEROS ABUES</Text><View style={styles.grid}>{APPS.filter(a=>!appSearch.trim()||a[0].toLocaleLowerCase("es-MX").includes(appSearch.trim().toLocaleLowerCase("es-MX"))).map((a,i)=>tile(a[0],a[1],i))}</View><Text style={{color:fg,fontSize:18,fontWeight:"900",marginVertical:10}}>APLICACIONES INSTALADAS</Text>{apps.filter(a=>!appSearch.trim()||a.label.toLocaleLowerCase('es-MX').includes(appSearch.trim().toLocaleLowerCase('es-MX'))||(appAliases[a.packageName]||'').toLocaleLowerCase('es-MX').includes(appSearch.trim().toLocaleLowerCase('es-MX'))).sort((a,b)=>(appAliases[a.packageName]||a.label).localeCompare(appAliases[b.packageName]||b.label,'es')).map(a=><View key={a.packageName} style={styles.appRow}>{a.icon?<Image source={{uri:'data:image/png;base64,'+a.icon}} style={styles.appIconSmall}/>:<View style={styles.appIconSmall}/>}<TouchableOpacity style={{flex:1}} onPress={()=>{const label=appAliases[a.packageName]||a.label;twoTap('installed:'+a.packageName,label,()=>{setAllAppsVisible(false);if(Launcher?.speakAndOpenApp)void Launcher.speakAndOpenApp(label,a.packageName).catch(()=>openPackages([a.packageName]));else void openPackages([a.packageName]);});}}><Text style={{color:fg,fontSize:20,fontWeight:'900'}}>{appAliases[a.packageName]||a.label}</Text><Text style={{color:muted,fontSize:12}}>{a.label}</Text></TouchableOpacity><TouchableOpacity style={styles.edit} onPress={()=>twoTap('alias-app:'+a.packageName,'Cambiar nombre de '+(appAliases[a.packageName]||a.label),()=>{setAliasPackage(a.packageName);setAliasDraft(appAliases[a.packageName]||a.label);})}><Text style={styles.white}>NOMBRE</Text></TouchableOpacity><TouchableOpacity style={[styles.edit,{backgroundColor:extraHomeApps.includes(a.packageName)?'#16834A':'#687582'}]} onPress={()=>twoTap('extra-toggle:'+a.packageName,(extraHomeApps.includes(a.packageName)?'Quitar de Inicio ':'Agregar a Inicio ')+(appAliases[a.packageName]||a.label),()=>setExtraHomeApps(old=>old.includes(a.packageName)?old.filter(x=>x!==a.packageName):[...old,a.packageName]))}><Text style={styles.white}>{extraHomeApps.includes(a.packageName)?'INICIO ✓':'A INICIO'}</Text></TouchableOpacity></View>)}</ScrollView><TouchableOpacity style={styles.action} onPress={()=>{if(voice)say('Cerrar');setAllAppsVisible(false);}}><Text style={styles.white}>CERRAR</Text></TouchableOpacity></View></View></Modal>
  <Modal visible={phoneVisible} animationType="slide" onRequestClose={()=>setPhoneVisible(false)}>
   <View style={{flex:1,backgroundColor:'#EEF5FA',paddingTop:insets.top+8}}>
    <View style={{flexDirection:'row',alignItems:'center',padding:12,backgroundColor:'#DCEEFF'}}><TouchableOpacity onPress={()=>{if(voice)say('Volver a Inicio');setPhoneVisible(false);}} style={{padding:12,backgroundColor:'#315D86',borderRadius:12}}><Text style={{color:'#FFF',fontSize:18,fontWeight:'900'}}>← VOLVER</Text></TouchableOpacity><Text style={{fontSize:22,fontWeight:'900',color:'#17354B',marginLeft:14}}>TELÉFONO</Text></View>
    <PhoneDialer contacts={contacts} contactsLoading={contactsLoading} initialNumber={dialerInitialNumber} callLog={callLog} callLogLoading={callLogLoading} callLogPermission={callLogPermission} onLoadCallLog={loadCallLog} onCall={phone=>{setPhoneVisible(false);void callContact(phone);}} onOpenSystemDialer={openSystemDialer} onClose={()=>setPhoneVisible(false)} onSaveContact={number=>{void addNewContact(number);}} fontSize={font} onSelectTap={twoTap} selectedItem={selectedItem} onSpeak={s=>{if(voice)say(s);}}/>
   </View>
  </Modal>
  <Modal visible={activeFeature!==null} animationType="slide" onRequestClose={()=>setActiveFeature(null)}>
   <View style={{flex:1,backgroundColor:'#EEF5FA',paddingTop:insets.top+8}}>
    <View style={{flexDirection:'row',alignItems:'center',padding:12,backgroundColor:'#DCEEFF'}}><TouchableOpacity onPress={()=>{if(voice)say('Volver a Inicio');setActiveFeature(null);}} style={{padding:12,backgroundColor:'#315D86',borderRadius:12}}><Text style={{color:'#FFF',fontSize:18,fontWeight:'900'}}>← VOLVER</Text></TouchableOpacity><Text style={{fontSize:22,fontWeight:'900',color:'#17354B',marginLeft:14}}>{activeFeature==='medicine'?'MEDICINAS Y CITAS':activeFeature==='shopping'?'LISTA DE COMPRAS':activeFeature==='alarms'?'ALARMAS':activeFeature==='help'?'AYUDA':'GALERÍA DE FOTOS'}</Text></View>
    {activeFeature==='medicine'?<MedicineReminders schedule={async(r:Reminder)=>{try{if(Platform.OS==='android'&&Platform.Version>=33){const notif=await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as any);if(notif!==PermissionsAndroid.RESULTS.GRANTED){Alert.alert('Notificaciones','Permite las notificaciones para mostrar la alarma en pantalla completa.');return false;}}const fullScreen=await Launcher?.requestFullScreenAlarmPermission?.();if(fullScreen===false){Alert.alert('Pantalla completa','Activa el permiso de pantalla completa para FerOs y vuelve a guardar el recordatorio.');return false;}const granted=await Launcher?.requestExactAlarmPermission?.();if(granted===false){Alert.alert('Permiso necesario','Activa “Alarmas y recordatorios” para FerOs y vuelve a guardar el recordatorio.');return false;}const now=new Date();let target=new Date(now);target.setHours(r.hour,r.minute,0,0);let found=false;for(let d=0;d<8;d++){const candidate=new Date(now);candidate.setDate(now.getDate()+d);candidate.setHours(r.hour,r.minute,0,0);if((r.days.length===0||r.days.includes(candidate.getDay()))&&candidate.getTime()>now.getTime()){target=candidate;found=true;break;}}if(!found)target.setDate(target.getDate()+1);return await Launcher?.scheduleMedicineAlarm?.(r.id,r.name,r.dose,target.getTime(),r.photo,JSON.stringify(r.days),r.kind)||false;}catch{return false;}}} loadHistory={async()=>await Launcher?.getMedicineHistory?.()||[]} onCancel={async id=>{await Launcher?.cancelMedicineAlarm?.(id);}} onPickPhoto={()=>setActiveFeature('gallery-pick')} onTakePhoto={async()=>{const uri=await Launcher?.captureMedicinePhoto?.()||'';if(uri)setMedicinePhotoDraft(uri);return uri;}} photoUri={medicinePhotoDraft} onSpeak={s=>{if(voice)say(s);}} onSelectTap={twoTap} selectedItem={selectedItem}/>:null}
    {activeFeature==='gallery'?<PhotoGallery onSpeak={s=>{if(voice)say(s);}} onSelectTap={twoTap} selectedItem={selectedItem}/>:null}
    {activeFeature==='gallery-pick'?<PhotoGallery selectMode onChoose={uri=>{setMedicinePhotoDraft(uri);setActiveFeature('medicine');}} onSpeak={s=>{if(voice)say(s);}} onSelectTap={twoTap} selectedItem={selectedItem}/>:null}
    {activeFeature==='shopping'?<ShoppingList onSpeak={s=>{if(voice)say(s);}} onSelectTap={twoTap} selectedItem={selectedItem} onDictate={async()=>await Launcher?.startSpeechRecognition?.()||''}/>:null}
    {activeFeature==='alarms'?<Alarms schedule={scheduleAlarmNative} cancel={cancelAlarmNative} fontSize={font} onSpeak={voice?say:undefined} onSelectTap={twoTap} selectedItem={selectedItem}/>:null}
    {activeFeature==='help'?<ScrollView contentContainerStyle={{padding:16}}>
     <Text style={styles.helpTitle}>Cómo usar FerOs</Text>
     {[
      ['LLAMAR','Abre el teléfono de FerOs: números grandes para marcar, botón verde LLAMAR y GUARDAR CONTACTO. Arriba también están tus llamadas recientes y tus contactos.'],
      ['CONTACTOS','Toda tu agenda con buscador. En la pestaña EMERGENCIA están tus 20 personas de emergencia: desliza a la izquierda desde Inicio para llegar directo.'],
      ['EMERGENCIA','Toca la foto de una persona y FerOs dice su nombre y hace lo que elegiste: llamar directo, llamar por WhatsApp, abrir su chat de WhatsApp o abrir Mensajes. Con «Editar» agregas hasta 20 personas, cambias qué hace cada foto o quitas a alguien sin borrarlo de tu agenda.'],
      ['ALARMAS','Crea alarmas en dos pasos: primero la hora y después para qué es. También está el botón ALARMAS junto a la hora en Inicio.'],
      ['LINTERNA','El botón junto a la hora enciende y apaga la linterna del teléfono. Cuando está encendida, el botón se ve amarillo.'],
      ['NOTIFICACIONES','La tira debajo de la fecha muestra tus avisos recientes y explica cada uno en palabras claras. Tócala para verlos.'],
      ['Deslizar','Desliza a la izquierda en Inicio para ir a Contactos de emergencia y a la derecha para volver. Baja en Inicio para ver más aplicaciones.'],
      ['APLICACIONES','El botón grande APLICACIONES en Inicio muestra todas las aplicaciones del teléfono y las funciones de FerOs, con buscador.'],
      ['EDITAR INICIO','Toca EDITAR INICIO para quitar botones de la pantalla principal con «✕ QUITAR» o poner nuevos con «＋ AGREGAR APLICACIÓN». Al terminar toca LISTO. Nada se borra del teléfono.'],
      ['COMPRAS','Escribe el producto y FerOs te sugiere nombres mexicanos para tocarlos. El precio se pone deslizando las barras de pesos y centavos, sin teclear.'],
      ['Un toque','Al tocar un botón, FerOs primero dice su nombre en voz alta y luego lo abre. Solo lo que borra o quita algo pide tocar otra vez para confirmar.'],
     ].map(([t,d])=><View key={t} style={styles.helpCard}><Text style={styles.helpCardTitle}>{t}</Text><Text style={styles.helpCardText}>{d}</Text></View>)}
     <TouchableOpacity style={[styles.refresh,{backgroundColor:'#315D86'}]} onPress={()=>twoTap('help-settings','Ir a Ajustes',()=>{setActiveFeature(null);go(4);})}>
      <Text style={styles.white}>IR A AJUSTES</Text>
     </TouchableOpacity>
    </ScrollView>:null}
   </View>
  </Modal>
  <Modal visible={aliasPackage!==null} transparent animationType="fade" onRequestClose={()=>setAliasPackage(null)}><View style={styles.backdrop}><View style={[styles.modal,{backgroundColor:card}]}><Text style={[styles.title,{color:fg,fontSize:23}]}>NOMBRE COTIDIANO</Text><Text style={{color:muted}}>Por ejemplo: Banco, Radio o Fotos.</Text><TextInput value={aliasDraft} onChangeText={setAliasDraft} maxLength={28} placeholder="Nombre fácil de recordar" style={styles.input}/><Text style={{color:fg,fontWeight:'900',marginTop:12}}>ICONO</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:9,marginTop:8}}>{ICON_NAMES.map(iconName=><TouchableOpacity key={iconName} onPress={()=>{if(voice)say('Icono '+ICON_LABELS[iconName]);if(aliasPackage)setIconOverrides(old=>({...old,[aliasPackage]:iconName}));}} style={{padding:4,borderRadius:14,borderWidth:iconOverrides[aliasPackage||'']===iconName?3:1,borderColor:iconOverrides[aliasPackage||'']===iconName?'#16834A':'#AAB5C0'}}><FerIcon name={iconName} size={42}/><Text style={{fontSize:10,color:fg,textAlign:'center'}}>{ICON_LABELS[iconName]}</Text></TouchableOpacity>)}</View><View style={styles.row}><TouchableOpacity style={[styles.action,{backgroundColor:'#687582'}]} onPress={()=>{if(voice)say('Cancelar');setAliasPackage(null);}}><Text style={styles.white}>CANCELAR</Text></TouchableOpacity><TouchableOpacity style={[styles.action,{backgroundColor:'#16834A'}]} onPress={()=>twoTap('alias-save','Guardar nombre e icono',()=>{if(aliasPackage){const fallback=aliasPackage.startsWith('builtin:')?aliasPackage.slice(8):apps.find(a=>a.packageName===aliasPackage)?.label||'';setAppAliases(old=>({...old,[aliasPackage]:aliasDraft.trim()||fallback}));if(!aliasPackage.startsWith('builtin:')){setVisibleApps(old=>old.includes(aliasPackage)?old:[...old,aliasPackage]);setExtraHomeApps(old=>old.includes(aliasPackage)?old:[...old,aliasPackage]);}}setAliasPackage(null);})}><Text style={styles.white}>GUARDAR</Text></TouchableOpacity></View></View></View></Modal>
 </View>;
}
const styles=StyleSheet.create({root:{flex:1},top:{height:42,paddingHorizontal:14,flexDirection:'row',justifyContent:'space-between',alignItems:'center'},clock:{alignItems:'center',paddingVertical:12},time:{flex:1,fontSize:52,fontWeight:'900',textAlign:'center'},whatsapp:{backgroundColor:'#16834A',borderRadius:18,padding:15,flexDirection:'row',alignItems:'center',gap:14},whatsappText:{fontSize:25,color:'#FFF',fontWeight:'900'},section:{fontSize:18,fontWeight:'900',marginTop:16,marginBottom:8},card:{padding:16,borderRadius:16,marginBottom:12},grid:{flexDirection:'row',flexWrap:'wrap',gap:10,justifyContent:'space-between'},tile:{width:'48%',minHeight:158,borderRadius:22,alignItems:'center',justifyContent:'center'},glyph:{fontSize:58,color:'#FFF'},tileText:{fontSize:18,fontWeight:'900',color:'#FFF'},title:{fontSize:32,fontWeight:'900',marginTop:12,marginBottom:8},contact:{width:'48%',height:135,borderRadius:18,justifyContent:'center',alignItems:'center'},contactText:{fontSize:22,fontWeight:'900',color:'#FFF'},contactList:{gap:9,marginTop:12},contactCard:{minHeight:82,borderRadius:15,padding:10,flexDirection:'row',alignItems:'center',gap:12},contactAvatar:{width:58,height:58,borderRadius:29,backgroundColor:'#526B8A',alignItems:'center',justifyContent:'center',overflow:'hidden'},contactPhoto:{width:58,height:58,borderRadius:29},contactInitial:{fontSize:26,fontWeight:'900',color:'#FFF'},contactName:{fontWeight:'900'},callButton:{backgroundColor:'#16834A',paddingHorizontal:12,paddingVertical:13,borderRadius:11},channel:{padding:14,borderRadius:18,marginBottom:14},channelHead:{flexDirection:'row',alignItems:'center',gap:8},channelTitle:{fontSize:19,fontWeight:'900'},edit:{backgroundColor:'#245C91',padding:10,borderRadius:10},white:{color:'#FFF',fontWeight:'900'},video:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:12,borderTopWidth:1,borderTopColor:'#DCE3EA'},thumb:{width:112,height:66,borderRadius:9,backgroundColor:'#DCE3EA'},plusCard:{minHeight:142,borderRadius:18,borderWidth:2,borderStyle:'dashed',borderColor:'#9AA7B4',alignItems:'center',justifyContent:'center',marginBottom:14},plus:{fontSize:56,color:'#D52B2B',fontWeight:'900'},refresh:{backgroundColor:'#D52B2B',padding:14,borderRadius:12,alignItems:'center',marginBottom:14},nav:{height:54,backgroundColor:'#DCE3EA',flexDirection:'row',justifyContent:'space-around',alignItems:'center'},navText:{fontSize:15,fontWeight:'900'},input:{borderWidth:1,borderColor:'#AAB5C0',borderRadius:10,padding:12,fontSize:15,backgroundColor:'#FFF',color:'#17212B',marginTop:8},row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12,marginTop:12},adjust:{fontSize:26,color:'#1769AA',fontWeight:'900'},backdrop:{flex:1,backgroundColor:'rgba(0,0,0,.65)',justifyContent:'center',padding:22},modal:{padding:20,borderRadius:20},action:{flex:1,backgroundColor:'#245C91',padding:14,borderRadius:12,alignItems:'center'},appIcon:{width:76,height:76,borderRadius:16},appIconSmall:{width:44,height:44,borderRadius:10,backgroundColor:'#DCE3EA'},appRow:{flexDirection:'row',alignItems:'center',gap:12,paddingVertical:10,borderBottomWidth:1,borderBottomColor:'#DCE3EA'},note:{paddingVertical:10,borderBottomWidth:1,borderBottomColor:'#DCE3EA'},clockRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,paddingTop:6},
clockSide:{width:86,minHeight:84,borderRadius:20,backgroundColor:'#FFFFFF',alignItems:'center',justifyContent:'center',paddingVertical:8,elevation:3,borderWidth:1,borderColor:'#DCE3EA'},
clockSideText:{fontSize:13,fontWeight:'900',color:'#17212B',marginTop:2},
dateLine:{fontSize:19,fontWeight:'900',textAlign:'center',marginTop:6,marginBottom:10},
notifStrip:{flexDirection:'row',alignItems:'center',gap:10,backgroundColor:'#FFFFFF',borderRadius:14,paddingHorizontal:14,paddingVertical:8,elevation:2,borderWidth:1,borderColor:'#DCE3EA'},
notifStripText:{flex:1,fontSize:19,fontWeight:'900',color:'#17212B'},
notifCount:{fontSize:14,fontWeight:'900',color:'#FFFFFF',backgroundColor:'#D64541',borderRadius:12,paddingHorizontal:9,paddingVertical:3,overflow:'hidden'},
notifChevron:{fontSize:16,fontWeight:'900',color:'#536170'},
notifPanel:{backgroundColor:'#FFFFFF',borderRadius:16,padding:12,marginTop:8,elevation:2,borderWidth:1,borderColor:'#DCE3EA'},
notifItem:{flexDirection:'row',gap:12,paddingVertical:12,borderTopWidth:1,borderTopColor:'#E6EDF3',alignItems:'flex-start'},
notifTitle:{fontSize:19,fontWeight:'900',color:'#17212B'},
notifText:{fontSize:17,color:'#37474F',marginTop:2},
notifWhen:{fontSize:13,fontWeight:'800',color:'#7A8A99',marginTop:3},
notifExplain:{fontSize:15,color:'#315D86',marginTop:5,lineHeight:21},
notifEmpty:{fontSize:17,color:'#536170',fontWeight:'700',lineHeight:24},
notifAll:{color:'#1D7BD8',fontWeight:'900',fontSize:16,textAlign:'center',marginTop:12,paddingVertical:6},
swipeHint:{alignItems:'center',paddingVertical:5},
swipeHintText:{fontSize:13,fontWeight:'700',color:'#8A9BA8'},
pagerDots:{flexDirection:'row',alignItems:'center',gap:5,marginTop:3},
pagerDot:{width:6,height:6,borderRadius:3,backgroundColor:'#C7D2DC'},
pagerDotActive:{backgroundColor:'#7A8A99'},
pagerText:{fontSize:11,fontWeight:'700',color:'#8A9BA8',marginLeft:3},
moreBelow:{fontSize:13,fontWeight:'700',color:'#8A9BA8',textAlign:'center',marginBottom:8},
helpTitle:{fontSize:28,fontWeight:'900',color:'#17354B',marginBottom:12},
helpCard:{backgroundColor:'#FFFFFF',borderRadius:16,padding:16,marginBottom:10,elevation:2,borderWidth:1,borderColor:'#DCE3EA'},
helpCardTitle:{fontSize:21,fontWeight:'900',color:'#17354B',marginBottom:5},
helpCardText:{fontSize:18,color:'#37474F',lineHeight:26},
menuHeader:{flexDirection:'row',alignItems:'center',gap:14,borderRadius:24,padding:16,marginBottom:14,overflow:'hidden',borderWidth:2,elevation:3},
menuBand:{position:'absolute',left:0,right:0},
menuIconCircle:{width:78,height:78,borderRadius:39,backgroundColor:'#FFFFFF',alignItems:'center',justifyContent:'center',elevation:2},
menuTitle:{fontWeight:'900'},
menuSubtitle:{fontSize:17,fontWeight:'700',lineHeight:23,marginTop:2},
homeButtonsRow:{flexDirection:'row',gap:10,marginBottom:14},
appsButton:{flex:1.25,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:10,backgroundColor:'#1D5FA8',borderRadius:22,minHeight:78,paddingHorizontal:12,elevation:4,borderWidth:3,borderColor:'#174A82'},
appsIconCircle:{width:56,height:56,borderRadius:28,backgroundColor:'#FFFFFF',alignItems:'center',justifyContent:'center'},
appsButtonText:{color:'#FFFFFF',fontSize:22,fontWeight:'900'},
editButton:{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:'#FFF3C4',borderRadius:22,minHeight:78,paddingHorizontal:10,elevation:3,borderWidth:3,borderColor:'#E8A400'},
doneButton:{backgroundColor:'#16834A',borderColor:'#0F5C34'},
editButtonText:{color:'#5C4300',fontSize:20,fontWeight:'900',textAlign:'center'},
homeButtonSelected:{borderColor:'#FFD600',borderWidth:6},
editBanner:{backgroundColor:'#FFF8E1',borderWidth:3,borderColor:'#E8A400',borderRadius:22,padding:16,marginBottom:14},
editBannerTitle:{fontSize:23,fontWeight:'900',color:'#5C4300',marginBottom:6},
editBannerText:{fontSize:18,fontWeight:'700',color:'#4A3A00',lineHeight:26,marginBottom:12},
addAppButton:{backgroundColor:'#16834A',borderRadius:18,minHeight:68,alignItems:'center',justifyContent:'center',paddingHorizontal:12,elevation:3},
addAppText:{color:'#FFFFFF',fontSize:21,fontWeight:'900',textAlign:'center'},
emptyHome:{fontSize:19,fontWeight:'800',color:'#37474F',lineHeight:27,backgroundColor:'#FFFFFF',borderRadius:18,padding:16,marginBottom:14,borderWidth:1,borderColor:'#DCE3EA'},
metroControls:{flexDirection:'row',flexWrap:'wrap',gap:4,justifyContent:'center',paddingTop:4},metroControl:{backgroundColor:'#173D5C',paddingHorizontal:7,paddingVertical:7,borderRadius:8},metroControlText:{color:'#FFF',fontWeight:'900',fontSize:12}});
