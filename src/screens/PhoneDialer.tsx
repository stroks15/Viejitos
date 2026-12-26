import React,{useEffect,useMemo,useState} from 'react';
import {ActivityIndicator,ScrollView,StyleSheet,Text,TextInput,TouchableOpacity,View} from 'react-native';
import PagedScreen from '../components/PagedScreen';

export type CallLogEntry={number:string;name:string;type:string;date:number;duration:number};
export type PhoneContact={id:string;name:string;photoUri?:string;phoneNumbers:string[]};

type Props={
 contacts:PhoneContact[];
 contactsLoading?:boolean;
 initialNumber?:string;
 callLog:CallLogEntry[];
 callLogLoading:boolean;
 callLogPermission:boolean;
 onLoadCallLog:()=>void;
 onCall:(phone:string)=>void;
 onOpenSystemDialer:()=>void;
 onSaveContact?:(number:string)=>void;
 onClose:()=>void;
 fontSize:number;
 /** Un toque: dice el nombre en voz alta y luego abre (twoTap de App). */
 onSelectTap?:(key:string,label:string,fn:()=>void)=>void;
 selectedItem?:string|null;
 onSpeak?:(text:string)=>void;
};

const TYPE_LABEL:Record<string,{label:string;color:string}>={
 entrante:{label:'↓ ENTRANTE',color:'#16834A'},
 saliente:{label:'↑ SALIENTE',color:'#1769AA'},
 perdida:{label:'✕ PERDIDA',color:'#C62828'},
 rechazada:{label:'⊘ RECHAZADA',color:'#C62828'},
 bloqueada:{label:'⛔ BLOQUEADA',color:'#C62828'},
 otro:{label:'• LLAMADA',color:'#536170'},
};

const KEYS:[string,string][]=[['1',''],['2','ABC'],['3','DEF'],['4','GHI'],['5','JKL'],['6','MNO'],['7','PQRS'],['8','TUV'],['9','WXYZ'],['*',''],['0','+'],['#','']];

const digitsOnly=(s:string)=>s.replace(/\D/g,'');

const formatDuration=(seconds:number)=>{
 if(!seconds||seconds<=0)return '';
 const m=Math.floor(seconds/60),s=seconds%60;
 return m>0?`${m}:${String(s).padStart(2,'0')} min`:`${s} seg`;
};

const formatDate=(ms:number)=>{
 if(!ms)return '';
 const d=new Date(ms);
 return d.toLocaleDateString('es-MX',{day:'numeric',month:'short'})+' · '+d.toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'});
};

export default function PhoneDialer({contacts,contactsLoading,initialNumber,callLog,callLogLoading,callLogPermission,onLoadCallLog,onCall,onOpenSystemDialer,onSaveContact,onClose,fontSize,onSelectTap,selectedItem,onSpeak}:Props){
 const selectTap=onSelectTap||((_k:string,_l:string,fn:()=>void)=>fn());
 const [tab,setTab]=useState<'teclado'|'recientes'|'contactos'>('teclado');
 const [dialed,setDialed]=useState('');
 // Número que llegó por un ACTION_DIAL entrante (otra app pidió marcar).
 useEffect(()=>{if(initialNumber)setDialed(initialNumber);},[initialNumber]);
 const [filter,setFilter]=useState<'todas'|'perdidas'|'entrantes'|'salientes'>('todas');
 const [search,setSearch]=useState('');

 const match=useMemo(()=>{
  const d=digitsOnly(dialed);
  if(d.length<3)return null;
  return contacts.find(c=>c.phoneNumbers.some(p=>{const pd=digitsOnly(p);return pd.endsWith(d)||(d.length>=7&&pd.includes(d));}))||null;
 },[dialed,contacts]);

 const filteredLog=useMemo(()=>{
  if(filter==='todas')return callLog;
  if(filter==='perdidas')return callLog.filter(e=>e.type==='perdida'||e.type==='rechazada');
  if(filter==='entrantes')return callLog.filter(e=>e.type==='entrante');
  return callLog.filter(e=>e.type==='saliente');
 },[callLog,filter]);

 const filteredContacts=useMemo(()=>{
  const q=search.trim().toLocaleLowerCase('es-MX');
  if(!q)return contacts;
  return contacts.filter(c=>c.name.toLocaleLowerCase('es-MX').includes(q)||c.phoneNumbers.some(p=>p.toLowerCase().includes(q)));
 },[contacts,search]);

 // Filas de Recientes/Contactos: la altura crece con la letra elegida.
 const recentItemHeight=Math.max(112,Math.round(fontSize*1.2+82));
 const contactItemHeight=Math.max(80,Math.round(fontSize*1.2+48));

 const pressKey=(key:string)=>{onSpeak?.(key==='*'?'asterisco':key==='#'?'gato':key);setDialed(v=>(v+key).slice(0,15));};

 const tabButton=(id:'teclado'|'recientes'|'contactos',label:string)=>(
  <TouchableOpacity key={id} style={[s.tab,tab===id?s.tabActive:null]} onPress={()=>{onSpeak?.(label.charAt(0)+label.slice(1).toLowerCase());setTab(id);}}>
   <Text style={[s.tabText,tab===id?s.tabTextActive:null]}>{label}</Text>
  </TouchableOpacity>
 );

 return <View style={s.root}>
  <View style={s.tabs}>{tabButton('teclado','TECLADO')}{tabButton('recientes','RECIENTES')}{tabButton('contactos','CONTACTOS')}</View>
  {tab==='teclado'?<ScrollView contentContainerStyle={s.teclado}>
   <View style={s.display}>
    <Text style={s.number} numberOfLines={1}>{dialed||'Marca un número'}</Text>
    <Text style={s.match}>{match?match.name:''}</Text>
   </View>
   <View style={s.keys}>
    {KEYS.map(([key,letters])=>(
     <TouchableOpacity key={key} style={s.key} onPress={()=>pressKey(key)} onLongPress={key==='0'?()=>setDialed((v:string)=>(v+'+').slice(0,15)):undefined} accessibilityLabel={'Tecla '+key}>
      <Text style={s.keyDigit}>{key}</Text>
      {letters?<Text style={s.keyLetters}>{letters}</Text>:null}
     </TouchableOpacity>
    ))}
   </View>
   <TouchableOpacity style={[s.callBtn,{backgroundColor:dialed?'#16834A':'#9AA7B4'},selectedItem==='dial-call'?{borderWidth:5,borderColor:'#E8A400'}:null]} onPress={()=>{if(dialed)selectTap('dial-call','Llamar a '+(match?match.name:dialed),()=>onCall(dialed));}} disabled={!dialed} accessibilityLabel="Llamar">
    <Text style={s.callText}>☎ LLAMAR</Text>
   </TouchableOpacity>
   <View style={s.keyRow}>
    <TouchableOpacity style={[s.actionBtn,{backgroundColor:'#687582'}]} onPress={()=>{onSpeak?.('Borrar');setDialed(v=>v.slice(0,-1));}} onLongPress={()=>{onSpeak?.('Borrar todo el número');setDialed('');}} disabled={!dialed} accessibilityLabel="Borrar un dígito. Mantén pulsado para borrar todo">
     <Text style={s.actionText} numberOfLines={2}>⌫ BORRAR</Text>
    </TouchableOpacity>
    <TouchableOpacity style={[s.actionBtn,{backgroundColor:dialed?'#245C91':'#9AA7B4'},selectedItem==='dial-save'?{borderWidth:5,borderColor:'#E8A400'}:null]} onPress={()=>{if(dialed)selectTap('dial-save','Guardar contacto '+dialed,()=>onSaveContact?.(dialed));}} disabled={!dialed} accessibilityLabel="Guardar contacto">
     <Text style={s.actionText} numberOfLines={2}>＋ GUARDAR CONTACTO</Text>
    </TouchableOpacity>
   </View>
   <Text style={s.hint}>Marca el número y toca LLAMAR. Mantén pulsado el 0 para el signo + y BORRAR para quitar todo. Si el número es de un contacto guardado, verás su nombre arriba.</Text>
  </ScrollView>:null}
  {tab==='recientes'?<View style={s.listPage}>
   <View style={s.filters}>
    {(['todas','perdidas','entrantes','salientes'] as const).map(f=>(
     <TouchableOpacity key={f} style={[s.filter,filter===f?s.filterActive:null]} onPress={()=>{onSpeak?.('Llamadas '+f);setFilter(f);}}>
      <Text style={[s.filterText,filter===f?s.filterTextActive:null]}>{f.toUpperCase()}</Text>
     </TouchableOpacity>
    ))}
   </View>
   <TouchableOpacity style={s.refreshBtn} onPress={()=>{onSpeak?.('Actualizar llamadas recientes');onLoadCallLog();}}><Text style={s.refreshText}>↻ ACTUALIZAR</Text></TouchableOpacity>
   {!callLogPermission?<View style={s.notice}><Text style={s.noticeText}>FerOs necesita permiso para mostrar el historial de llamadas.</Text><TouchableOpacity style={s.refreshBtn} onPress={()=>{onSpeak?.('Dar permiso de historial de llamadas');onLoadCallLog();}}><Text style={s.refreshText}>DAR PERMISO</Text></TouchableOpacity></View>
   :callLogLoading?<ActivityIndicator size="large" color="#1976D2"/>
   :filteredLog.length===0?<Text style={s.empty}>No hay llamadas {filter==='todas'?'registradas':filter}.</Text>
   :<View style={{flex:1}}><PagedScreen style={{flex:1}} items={filteredLog} itemHeight={recentItemHeight} columns={1} gap={10} resetKey={filter} onSpeak={onSpeak} keyExtractor={(entry,i)=>entry.number+'-'+entry.date+'-'+i} empty={false} renderItem={entry=>{
    const t=TYPE_LABEL[entry.type]||TYPE_LABEL.otro;
    return <View style={[s.logRow,{flex:1,marginBottom:0},selectedItem==='recent:'+entry.number+'-'+entry.date?{borderWidth:4,borderColor:'#E8A400'}:null]}>
     <TouchableOpacity style={{flex:1}} onPress={()=>selectTap('recent:'+entry.number+'-'+entry.date,'Llamar a '+(entry.name||entry.number),()=>onCall(entry.number))}>
      <Text style={[s.logName,{fontSize:Math.max(19,fontSize-4)}]} numberOfLines={1}>{entry.name||entry.number}</Text>
      <Text style={{color:t.color,fontWeight:'900',fontSize:15}}>{t.label}{entry.duration>0?` · ${formatDuration(entry.duration)}`:''}</Text>
      <Text style={{color:'#536170',fontSize:15}}>{formatDate(entry.date)}</Text>
      <Text style={{color:'#16834A',fontWeight:'900',fontSize:15,marginTop:4}}>Toca para devolver la llamada</Text>
     </TouchableOpacity>
     <TouchableOpacity style={s.toDialer} onPress={()=>{onSpeak?.('Número '+(entry.name||entry.number)+' al teclado');setDialed(entry.number);setTab('teclado');}}>
      <Text style={s.toDialerText}>⌨{'\n'}AL TECLADO</Text>
     </TouchableOpacity>
    </View>;
   }}/></View>}
  </View>:null}
  {tab==='contactos'?<View style={s.listPage}>
   <TextInput value={search} onChangeText={setSearch} placeholder="Buscar por nombre o número" style={s.input}/>
   <Text style={s.count}>{filteredContacts.length} contactos</Text>
   {contactsLoading&&filteredContacts.length===0?<ActivityIndicator size="large" color="#1976D2"/>:null}
   {!contactsLoading&&filteredContacts.length===0?<Text style={s.empty}>No se encontró ningún contacto con esa búsqueda.</Text>:null}
   <View style={{flex:1}}><PagedScreen style={{flex:1}} items={filteredContacts} itemHeight={contactItemHeight} columns={1} gap={10} resetKey={search} onSpeak={onSpeak} keyExtractor={c=>c.id} empty={false} renderItem={c=>{
    const phone=c.phoneNumbers[0]||'';
    return <TouchableOpacity style={[s.contactRow,{height:contactItemHeight,marginBottom:0},selectedItem==='dial-contact:'+c.id?{borderWidth:4,borderColor:'#E8A400'}:null]} onPress={()=>{if(phone)selectTap('dial-contact:'+c.id,'Llamar a '+c.name,()=>onCall(phone));}} disabled={!phone}>
     <View style={s.avatar}><Text style={s.initial}>{c.name?.[0]?.toUpperCase()||'?'}</Text></View>
     <View style={{flex:1}}>
      <Text style={[s.logName,{fontSize:Math.max(19,fontSize-4)}]} numberOfLines={1}>{c.name}</Text>
      <Text style={{color:'#536170',fontSize:16}}>{phone||'Sin teléfono'}</Text>
     </View>
     <Text style={s.callBadge}>☎ LLAMAR</Text>
    </TouchableOpacity>;
   }}/></View>
  </View>:null}
  <View style={s.footer}>
   <TouchableOpacity style={[s.systemBtn,selectedItem==='system-dialer'?{borderWidth:4,borderColor:'#E8A400'}:null]} onPress={()=>selectTap('system-dialer','Abrir teléfono del sistema',onOpenSystemDialer)}>
    <Text style={s.systemText}>📞 ABRIR TELÉFONO DEL SISTEMA</Text>
   </TouchableOpacity>
   <TouchableOpacity style={s.closeBtn} onPress={()=>{onSpeak?.('Volver a Inicio');onClose();}}><Text style={s.closeText}>← VOLVER A INICIO</Text></TouchableOpacity>
  </View>
 </View>;
}

const s=StyleSheet.create({
 root:{flex:1,backgroundColor:'#EEF5FA'},
 tabs:{flexDirection:'row',gap:8,padding:12},
 tab:{flex:1,paddingVertical:14,borderRadius:12,backgroundColor:'#FFF',alignItems:'center',borderWidth:2,borderColor:'#AAB5C0'},
 tabActive:{backgroundColor:'#245C91',borderColor:'#245C91'},
 tabText:{fontWeight:'900',fontSize:17,color:'#245C91'},
 tabTextActive:{color:'#FFF'},
 teclado:{padding:12,paddingBottom:24},
 display:{backgroundColor:'#FFF',borderRadius:16,padding:16,minHeight:96,justifyContent:'center',marginBottom:12},
 number:{fontSize:34,fontWeight:'900',color:'#17212B'},
 match:{fontSize:20,fontWeight:'900',color:'#16834A',marginTop:4},
 keys:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:10},
 key:{width:'31%',height:74,borderRadius:16,backgroundColor:'#FFF',alignItems:'center',justifyContent:'center',borderWidth:2,borderColor:'#DCE3EA'},
 keyDigit:{fontSize:32,fontWeight:'900',color:'#17212B'},
 keyLetters:{fontSize:11,fontWeight:'900',color:'#536170',letterSpacing:2},
 keyRow:{flexDirection:'row',gap:10,marginTop:12},
 callBtn:{paddingVertical:20,borderRadius:16,alignItems:'center',marginTop:12,elevation:3},
 callText:{color:'#FFF',fontWeight:'900',fontSize:26},
 actionBtn:{flex:1,paddingVertical:18,paddingHorizontal:10,borderRadius:14,alignItems:'center',justifyContent:'center'},
 actionText:{color:'#FFF',fontWeight:'900',fontSize:18,textAlign:'center'},
 hint:{color:'#536170',fontSize:15,textAlign:'center',marginTop:14,fontWeight:'700'},
 listPage:{flex:1,padding:12},
 filters:{flexDirection:'row',flexWrap:'wrap',gap:8,marginBottom:10},
 filter:{paddingVertical:10,paddingHorizontal:14,borderRadius:20,backgroundColor:'#FFF',borderWidth:2,borderColor:'#AAB5C0'},
 filterActive:{backgroundColor:'#245C91',borderColor:'#245C91'},
 filterText:{fontWeight:'900',fontSize:14,color:'#245C91'},
 filterTextActive:{color:'#FFF'},
 refreshBtn:{backgroundColor:'#245C91',padding:14,borderRadius:12,alignItems:'center',marginBottom:12},
 refreshText:{color:'#FFF',fontWeight:'900',fontSize:17},
 notice:{backgroundColor:'#FFF',borderRadius:14,padding:16,marginBottom:12},
 noticeText:{color:'#17212B',fontWeight:'800',fontSize:18,marginBottom:12},
 empty:{color:'#536170',fontSize:18,fontWeight:'800',textAlign:'center',marginTop:24},
 logRow:{backgroundColor:'#FFF',borderRadius:14,padding:14,marginBottom:10,flexDirection:'row',alignItems:'center',gap:10},
 logName:{fontWeight:'900',color:'#17212B'},
 toDialer:{backgroundColor:'#DCEEFF',borderRadius:10,paddingVertical:10,paddingHorizontal:12,alignItems:'center'},
 toDialerText:{color:'#245C91',fontWeight:'900',fontSize:13,textAlign:'center'},
 input:{borderWidth:1,borderColor:'#AAB5C0',borderRadius:10,padding:12,fontSize:17,backgroundColor:'#FFF',color:'#17212B',marginBottom:8},
 count:{color:'#536170',fontWeight:'900',fontSize:16,marginBottom:8},
 contactRow:{backgroundColor:'#FFF',borderRadius:14,padding:12,marginBottom:10,flexDirection:'row',alignItems:'center',gap:12},
 avatar:{width:56,height:56,borderRadius:28,backgroundColor:'#526B8A',alignItems:'center',justifyContent:'center'},
 initial:{fontSize:26,fontWeight:'900',color:'#FFF'},
 callBadge:{color:'#16834A',fontWeight:'900',fontSize:14},
 footer:{padding:12,paddingBottom:16,backgroundColor:'#DCEEFF'},
 systemBtn:{backgroundColor:'#245C91',padding:16,borderRadius:14,alignItems:'center',marginBottom:10},
 systemText:{color:'#FFF',fontWeight:'900',fontSize:18},
 closeBtn:{alignItems:'center',padding:8},
 closeText:{color:'#245C91',fontWeight:'900',fontSize:17},
});
