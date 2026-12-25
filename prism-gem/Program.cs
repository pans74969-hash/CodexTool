using V = System.Numerics.Vector3;
using Q = System.Numerics.Quaternion;
using static System.MathF;

partial class Prism
{
    const int Size=192;
    const float Radius=66;
    readonly record struct Face(V N,float H,bool Raw=false);
    readonly Face[] faces;
    readonly float t, center;
    readonly Q rot;
    readonly float scale=1;
    static readonly V light=V.Normalize(new V(-.61f,.68f,.46f));
    static readonly V fill=V.Normalize(new V(.9f,.25f,-.26f));

    // A convex cut, described by the outward planes of the table, crown, girdle and pavilion.
    Prism(float time)
    {
        t=Tau*time;
        center=.204f+.038f*Sin(t+.35f);
        rot=Q.CreateFromYawPitchRoll(.19f+t*.25f,0,0);
        rot=Q.CreateFromYawPitchRoll(0,.248f+.136f*Cos(t-.36f),-.149f*Cos(t+.5f))*rot;
        var cut=new List<Face>();
        void Add(float angle,float radial,float up,float d){
            V v=new V(Sin(angle)*radial,up,Cos(angle)*radial);
            cut.Add(new Face(V.Transform(V.Normalize(v),rot),d/v.Length()));
        }
        Add(0,0,1,.404f);
        for(int i=0;i<8;i++){
            float a=i*Tau/8;
            Add(a,.80f,1,.836f);
            Add(a+PI/8,.535f,1,.711f);
            Add(a,1.063f,-1,1.08f);
            for(int sign=-1;sign<=1;sign+=2){
                Add(a+sign*PI/16,1,0,.981f);
                Add(a+sign*PI/12,1.09f,1,1.089f);
                Add(a+sign*PI/13,1.132f,-1,1.124f);
            }
        }
        faces=cut.ToArray();
    }

    static float Clamp(float x)=>Math.Clamp(x,0,1);
    static float Sq(float x)=>x*x;
    static float Panel(float x,float w,float s)=>Clamp((w-Abs(x))/s+.5f);
    // Intensity and colour shift of the studio lights seen through a ray.
    (float power,float shift) Sky(V ray,V p)
    {
        V d=V.Normalize(ray+p*.39f+new V(.15f*Sin(t),.10f*Sin(t*2),0));
        float x=d.X,y=d.Y,z=d.Z;
        float a=V.Dot(light,d),b=V.Dot(fill,d);
        float value=.036f+.149f*Clamp(y+.35f)+.09f*Clamp(-z);
        float hue=.45f*x-.24f*y;
        value+=.47f*Clamp(3.5f*(a-.67f)) + 2.1f*Clamp((a-.911f)*19);
        value+=1.52f*Clamp((b-.928f)*20);
        value+=1.12f*Panel(y+.28f*x-.71f,.095f,.03f)*Clamp(7*(.44f-z));
        value+=.85f*Panel(y-.11f*x+.38f,.087f,.05f)*Clamp(9*(-z));
        value+=1.78f*Panel(x+.48f*y+.88f,.057f,.04f)*Clamp(4*(.6f-y));
        value+=.75f*Panel(x+.42f*y-.46f,.119f,.023f)*Clamp(-4*z);
        value+=.65f*Clamp((-y-.62f)*3.2f);
        if(y<-.25f) hue-=.67f;
        if(z<-.3f && x>.1f) hue+=.85f;
        return (value,hue);
    }
    // Intersect the primary ray with all half-spaces. The runner-up plane
    // also gives the distance from the visible ridge at each shading point.
    (float lum,float hue,float line) Trace(float x,float y)
    {
        V eye=new V(x,y,0);
        V dir=V.Normalize(new V( .119f*x,.119f*y,-1));
        float first=-5,last=5;
        int index=-1;
        for(int i=0;i<faces.Length;i++){
            var f=faces[i];
            float d=V.Dot(dir,f.N),h=f.H-V.Dot(eye,f.N);
            if(d<0){
                if(h<first*d){ first=h/d;index=i; }
            }else if(h<last*d)last=h/d;
            if(first>last)return (-1,0,0);
        }
        if(index<0)return (-1,0,0);
        V p=eye+first*dir,normal=faces[index].N;
        V surface=p;
        int front=index;
        float edge=10;
        for(int i=0;i<faces.Length;i++){
            if(i==index)continue;
            var f=faces[i];
            float gap=f.H-V.Dot(p,f.N);
            if(gap>.022f)continue;
            edge=Min(edge,gap/Sqrt(Max(.001f,1-Sq(V.Dot(normal,f.N)))));
        }
        float ndl=V.Dot(normal,light);
        float facing=Clamp(-V.Dot(dir,normal));
        var refl=Sky(V.Reflect(dir,normal),p);
        float fr=.118f+.882f*Pow(1-facing,5);
        float shine=refl.power*(.012f+fr*.99f);
        float lum=.026f+.022f*ndl+shine;
        float hue=refl.shift*shine;
        const float n=2.045f;
        dir=dir/n+normal*(facing/n-Sqrt(1-(1-facing*facing)/(n*n)));
        float energy=1-fr;
        for(int hop=0;hop<9 && energy>.035f;hop++){
            int hit=-1;
            float near=5;
            for(int i=0;i<faces.Length;i++){
                var f=faces[i];
                float dot=V.Dot(dir,f.N);
                if(dot<=.0001f || i==index)continue;
                float h=f.H-V.Dot(p,f.N);
                if(h<near*dot){ near=h/dot;hit=i; }
            }
            if(hit<0)break;
            index=hit;
            p+=near*dir;
            V m=faces[hit].N;
            float c=V.Dot(dir,m);
            float k=1-n*n*(1-c*c);
            energy*=Exp(-.205f*near);
            lum+=energy*.016f*near;
            if(k>0){
                float cosine=Sqrt(k);
                V exit=n*dir+(cosine-n*c)*m;
                var sky=Sky(exit,p);
                float r=.5f*(Sq((n*c-cosine)/(n*c+cosine))+Sq((c-n*cosine)/(c+n*cosine)));
                float v=sky.power*energy*(1-r);
                lum+=v;
                hue+=v*sky.shift;
                energy*=r;
            }
            dir=V.Reflect(dir,m);
        }
        float rim=Clamp((.014f-edge)*105)*(.145f+.43f*Clamp(ndl+.16f)+.42f*shine);
        if(faces[front].Raw){
            // Unpolished crystal scatters the reflection. Keep grain fixed in object space.
            V q=V.Transform(surface-offset,Q.Conjugate(rot));
            float grain=Grain(q);
            float cloud=.178f+.116f*ndl+.068f*grain+.037f*q.Y;
            float milky=Clamp(.139f+.12f*grain+.094f*ndl);
            return (Max(.08f,cloud+Min(.92f,lum)*milky), -.24f+.36f*grain, rim*.39f);
        }
        return (lum,hue/Max(.12f,lum),rim);
    }
    static readonly string[] colors={
        "0e0835 17105b 272094 283dda 136ffa 009fff 08ceff 2cf3ff 88fffd d3ffff ffffff",
        "1b0a4c 2c126e 4c1ba5 602fea 7657ff 9475ff b6a0ff d9bcff f1dfff fff6ff ffffff",
        "091540 0a235d 053e86 006ac1 009ada 00c5e8 00e7ea 32ffd7 92ffdb deffed ffffff"
    };
    static readonly float[] levels={.114f,.152f,.198f,.247f,.309f,.385f,.5f,.682f,.853f,1.21f};
    static readonly int[][] ramps=colors.Select(s=>s.Split(' ').Select(x=>Convert.ToInt32(x,16)).ToArray()).ToArray();
    static int Color(float lum,float hue){
        int k=0; while(k<levels.Length && levels[k]<lum)k++;
        return ramps[hue<-.36f?1:hue>.26f?2:0][k];
    }
    float[] Landmarks(){
        var points=new List<float>();
        for(int k=0;k<16;k++){
            float a=(k%8)*PI/4+(k<8?PI/8:0);
            float r=k<8?.57f:1f;
            V v=V.Transform(new V(Sin(a)*r,k<8?.404f:.012f,Cos(a)*r),rot);
            v/=1-.119f*v.Z;
            points.Add(Size*.5f-.5f+v.X*Radius);
            points.Add(Size*.5f-.5f-(v.Y+center)*Radius);
        }
        return points.ToArray();
    }
    int[] Render(){
        int[] data=new int[Size*Size];
        float radius=Radius*scale;
        for(int j=0;j<Size;j++)for(int i=0;i<Size;i++){
            float x=(i+.5f-Size*.5f)/radius, y=(Size*.5f-j-.5f)/radius-center;
            var s=Trace(x,y);
            if(s.lum<0)continue;
            // Keep a hard silhouette and quantize only once per pixel.
            float sum=s.lum, hue=s.hue, ridge=s.line;
            for(int k=0;k<4;k++){
                var b=Trace(x+((k&1)-.5f)*.56f/radius,y+((k>>1)-.5f)*.56f/radius);
                if(b.lum<0)b=s;
                sum+=Min(b.lum,1.5f);hue+=b.hue;ridge+=b.line;
            }
            data[j*Size+i]=Color(.2f*(sum+ridge),.2f*hue);
        }
        return data;
    }
    static void Main(string[] args){
        if(args.Length>0 && args[0]=="cut"){GenerateCuts();return;}
        int count=int.Parse(args[0]);
        Directory.CreateDirectory("work");
        Parallel.For(0,count,i=>{
            var prism=new Prism((float)i/count);
            File.WriteAllText($"work/{i}.json",System.Text.Json.JsonSerializer.Serialize(prism.Landmarks()));
            var frame=prism.Render();
            var bytes=new byte[frame.Length*4];
            Buffer.BlockCopy(frame,0,bytes,0,bytes.Length);
            File.WriteAllBytes($"work/{i}.raw",bytes);
        });
    }
}
