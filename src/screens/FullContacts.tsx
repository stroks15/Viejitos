import React,{useMemo,useState} from 'react';
import {ActivityIndicator,Alert,Image,Linking,Modal,StyleSheet,Text,TextInput,TouchableOpacity,View} from 'react-native';
import PagedScreen from '../components/PagedScreen';

export type PhoneContact={id:string;name:string;photoUri?:string;phoneNumbers:string[]};

type Props={
 contacts:PhoneContact[];
 loading:boolean;
 error:string;
 onReload:()=>void;
 onCall:(phone:string)=>void;
 onAddEmergency:(contact:PhoneContact)=>void;
 onAddNew:()=>void;
 onOpenContact:(id:string)=>void;
 fontSize:number;
 onSelectTap?:(key:string,label:string,fn:()=>void)=>void;
 selectedItem?:string|null;
 onSpeak?:(text:string)=>void;
};

const waNumber=(phone:string)=>{
 const digits=phone.replace(/\D/g,'');
 return digits.length===10?`52${digits}`:digits;
};

export default function FullContacts({contacts,loading,error,onReload,onCall,onAddEmergency,onAddNew,onOpenContact,fontSize,onSelectTap,selectedItem,onSpeak}:Props){
 const selectTap=onSelectTap||((_k:string,_l:string,fn:()=>void)=>fn());
 const sel=(key:string)=>selectedItem===key?{borderWidth:4,borderColor:'#E8A400'}:null;
 const [search,setSearch]=useState('');
 const [detail,setDetail]=useState<PhoneContact|null>(null);

 const filtered=useMemo(()=>{
  const q=search.trim().toLocaleLowerCase('es-MX');
  const sorted=[...contacts].sort((a,b)=>a.name.localeCompare(b.name,'es'));
  if(!q)return sorted;
  return sorted.filter(c=>c.name.toLocaleLowerCase('es-MX').includes(q)||c.phoneNumbers.some(p=>p.toLowerCase().includes(q)));
 },[contacts,search]);

 const openWhatsApp=(phone:string)=>{
  Linking.openURL('https://wa.me/'+waNumber(phone)).catch(()=>Alert.alert('WhatsApp','No se pudo abrir WhatsApp.'));
 };

 const openSms=(phone:string)=>{
  Linking.openURL('sms:'+phone.replace(/[^+0-9]/g,'')).catch(()=>Alert.alert('Mensajes','No se pudo abrir la aplicación de mensajes.'));
 };

 const detailPhone=detail?.phoneNumbers[0]||'';

 // Paginado por pantallas completas: solo se dibujan los contactos de la
 // página visible. Antes se dibujaba la agenda completa de golpe (con foto
 // por contacto) y la app se trababa hasta forzar cierre en agendas grandes.
 // La fila crece con la letra elegida para que nombre y número quepan.
 const itemHeight=Math.max(72,Math.round(fontSize*1.2+40));
 return <View style={{flex:1}}>
  <TextInput value={search} onChangeText={setSearch} placeholder="Buscar por nombre o número" style={s.input}/>
  <Text style={s.count}>{contacts.length} contactos en la agenda</Text>
  <TouchableOpacity style={[s.addBtn,sel('add-contact')]} onPress={()=>selectTap('add-contact','Agregar contacto nuevo',onAddNew)}>
   <Text style={s.addText}>＋ AGREGAR CONTACTO NUEVO</Text>
  </TouchableOpacity>
  {loading&&contacts.length===0?<ActivityIndicator size="large" color="#1976D2"/>:null}
  {error&&contacts.length===0?<View style={s.errorBox}>
   <Text style={s.errorText}>{error}</Text>
   <TouchableOpacity style={s.retryBtn} onPress={()=>{onSpeak?.('Dar permiso o reintentar');onReload();}}><Text style={s.retryText}>DAR PERMISO / REINTENTAR</Text></TouchableOpacity>
  </View>:null}
  {!loading&&filtered.length===0?<Text style={s.empty}>{contacts.length===0?'La agenda está vacía. Agrega un contacto nuevo o revisa el permiso de contactos.':'No se encontró ningún contacto con esa búsqueda.'}</Text>:null}
  <View style={{flex:1}}>
   <PagedScreen style={{flex:1}}
    items={filtered}
    itemHeight={itemHeight}
    columns={1}
    gap={10}
    resetKey={search}
    onSpeak={onSpeak}
    keyExtractor={c=>c.id}
    empty={false}
    renderItem={c=>{
     const phone=c.phoneNumbers[0]||'';
     return <TouchableOpacity style={[s.row,{height:itemHeight,marginBottom:0}]} onPress={()=>{onSpeak?.(c.name);setDetail(c);}}>
      <View style={s.avatar}><Text style={s.initial}>{c.name?.[0]?.toUpperCase()||'?'}</Text></View>
      <View style={{flex:1}}>
       <Text style={[s.name,{fontSize:Math.max(19,fontSize-4)}]} numberOfLines={1}>{c.name}</Text>
       <Text style={s.phone} numberOfLines={1}>{phone||'Sin teléfono'}{c.phoneNumbers.length>1?`  ·  +${c.phoneNumbers.length-1} más`:''}</Text>
      </View>
      <Text style={s.chevron}>›</Text>
     </TouchableOpacity>;
    }}
   />
  </View>
  <Modal visible={detail!==null} transparent animationType="slide" onRequestClose={()=>setDetail(null)}>
   <View style={s.backdrop}><View style={s.modal}>
    <Text style={s.modalTitle}>FICHA DEL CONTACTO</Text>
    {detail?.photoUri?<Image source={{uri:detail.photoUri}} style={s.bigPhoto}/>:<View style={[s.avatar,{width:96,height:96,borderRadius:48,alignSelf:'center',marginVertical:10}]}><Text style={[s.initial,{fontSize:40}]}>{detail?.name?.[0]?.toUpperCase()||'?'}</Text></View>}
    <Text style={s.detailName}>{detail?.name}</Text>
    {detail?.phoneNumbers.map(p=><Text key={p} style={s.detailPhone}>{p}</Text>)}
    {!detailPhone?<Text style={s.detailPhone}>Sin teléfono</Text>:null}
    <TouchableOpacity style={[s.bigBtn,{backgroundColor:'#16834A'},sel('fc-call')]} onPress={()=>{if(detail)selectTap('fc-call','Llamar a '+detail.name,()=>{setDetail(null);onCall(detailPhone);});}} disabled={!detailPhone}>
     <Text style={s.bigBtnText}>☎ LLAMAR</Text>
    </TouchableOpacity>
    <TouchableOpacity style={[s.bigBtn,{backgroundColor:'#16834A'},sel('fc-wa')]} onPress={()=>{if(detail)selectTap('fc-wa','WhatsApp de '+detail.name,()=>openWhatsApp(detailPhone));}} disabled={!detailPhone}>
     <Text style={s.bigBtnText}>🟢 WHATSAPP</Text>
    </TouchableOpacity>
    <TouchableOpacity style={[s.bigBtn,{backgroundColor:'#245C91'},sel('fc-sms')]} onPress={()=>{if(detail)selectTap('fc-sms','Mensaje SMS a '+detail.name,()=>openSms(detailPhone));}} disabled={!detailPhone}>
     <Text style={s.bigBtnText}>✉ MENSAJE SMS</Text>
    </TouchableOpacity>
    <TouchableOpacity style={[s.bigBtn,{backgroundColor:'#D71920'},sel('fc-emergency')]} onPress={()=>{if(detail)selectTap('fc-emergency','Agregar a '+detail.name+' a emergencia',()=>{onAddEmergency(detail);setDetail(null);});}}>
     <Text style={s.bigBtnText}>🆘 AGREGAR A EMERGENCIA</Text>
    </TouchableOpacity>
    <TouchableOpacity style={[s.bigBtn,{backgroundColor:'#526B8A'},sel('fc-system')]} onPress={()=>{if(detail)selectTap('fc-system','Ver a '+detail.name+' en la agenda del sistema',()=>onOpenContact(detail.id));}}>
     <Text style={s.bigBtnText}>VER EN AGENDA DEL SISTEMA</Text>
    </TouchableOpacity>
    <TouchableOpacity style={s.closeBtn} onPress={()=>{onSpeak?.('Cerrar');setDetail(null);}}><Text style={s.closeText}>CERRAR</Text></TouchableOpacity>
   </View></View>
  </Modal>
 </View>;
}

const s=StyleSheet.create({
 input:{borderWidth:1,borderColor:'#AAB5C0',borderRadius:10,padding:12,fontSize:17,backgroundColor:'#FFF',color:'#17212B',marginBottom:8},
 count:{color:'#536170',fontWeight:'900',fontSize:16,marginBottom:10},
 addBtn:{backgroundColor:'#16834A',padding:16,borderRadius:14,alignItems:'center',marginBottom:12},
 addText:{color:'#FFF',fontWeight:'900',fontSize:18},
 errorBox:{backgroundColor:'rgba(255,255,255,0.94)',borderRadius:14,padding:16,marginBottom:12},
 errorText:{color:'#17212B',fontWeight:'900',fontSize:18,marginBottom:10},
 retryBtn:{backgroundColor:'#D52B2B',padding:14,borderRadius:12,alignItems:'center'},
 retryText:{color:'#FFF',fontWeight:'900',fontSize:16},
 empty:{color:'#536170',fontSize:18,fontWeight:'800',textAlign:'center',marginTop:24},
 row:{backgroundColor:'#FFF',borderRadius:14,padding:12,marginBottom:10,height:72,flexDirection:'row',alignItems:'center',gap:12},
 photo:{width:56,height:56,borderRadius:28},
 avatar:{width:56,height:56,borderRadius:28,backgroundColor:'#526B8A',alignItems:'center',justifyContent:'center'},
 initial:{fontSize:26,fontWeight:'900',color:'#FFF'},
 name:{fontWeight:'900',color:'#17212B'},
 phone:{color:'#536170',fontSize:16,marginTop:2},
 chevron:{fontSize:30,color:'#9AA7B4',fontWeight:'900'},
 backdrop:{flex:1,backgroundColor:'rgba(0,0,0,.65)',justifyContent:'center',padding:22},
 modal:{backgroundColor:'#FFF',padding:20,borderRadius:20},
 modalTitle:{fontSize:22,fontWeight:'900',color:'#17212B',textAlign:'center'},
 bigPhoto:{width:96,height:96,borderRadius:48,alignSelf:'center',marginVertical:10},
 detailName:{fontSize:24,fontWeight:'900',color:'#17212B',textAlign:'center'},
 detailPhone:{fontSize:18,color:'#536170',textAlign:'center',marginTop:4},
 bigBtn:{padding:16,borderRadius:12,alignItems:'center',marginTop:10},
 bigBtnText:{color:'#FFF',fontWeight:'900',fontSize:18},
 closeBtn:{alignItems:'center',padding:12,marginTop:6},
 closeText:{color:'#245C91',fontWeight:'900',fontSize:17},
});
