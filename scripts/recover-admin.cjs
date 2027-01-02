const accounts=require('../accounts')
const storage=require('../storage')
const origin='https://kattangal-guesser.vercel.app'
async function recover(name,password,db,verify){
  if(await db.get('locations-v1/owner.bin')) throw Error('An owner already exists. No changes made.')
  let id,user
  const auth=accounts.service({
    async read(){return null},
    async save(key,data){id=key;user=data;return true}
  })
  const result=await auth.request({action:'register',name,password})
  const path='accounts-v1/'+id+'.json'
  if(await db.get(path)) throw Error('Profile already exists. No changes made.')
  const {etag}=await db.put(path,JSON.stringify(user))
  const response=await verify(result.cookie.split(';')[0])
  if(response.status===403){
    await db.del(path,{ifMatch:etag})
    throw Error('That username does not match the configured admin. Try your original username.')
  }
  if(response.status!==200 || !(await response.json()).admin)
    throw Error('Profile saved but verification failed. Try signing in and opening the admin page.')
  if((await db.get('locations-v1/owner.bin'))?.stream.toString()!==user.uid)
    throw Error('Owner record not confirmed.')
  user.sessions=[]
  await db.put(path,JSON.stringify(user),{ifMatch:etag})

}
module.exports=recover
if(require.main===module)(async()=>{
  if(process.env.KG_SUPABASE_URL!=='https://xfyanzvaeckxihapbzsu.supabase.co')throw Error('Check your local settings.')
  let input=''
  process.stdin.setEncoding('utf8')
  for await(const chunk of process.stdin) input+=chunk
  const {name,password}=JSON.parse(input)
  await recover(name,password,await storage(),cookie=>fetch(origin+'/api/locations?status=1',{
    headers:{cookie},redirect:'error',signal:AbortSignal.timeout(20000)
  }))
  console.log('Admin access verified. Sign in at '+origin+'/profile.html and open /admin.html')
})().catch(e=>{console.error(e instanceof SyntaxError?'Invalid input':e.message);process.exitCode=1})
