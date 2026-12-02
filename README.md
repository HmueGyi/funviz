## On Development Project

For Humble go for main branch 
if the robot doens't move

    change the msg type of cmd velocity (find with jazzy I commented them)

# $\color{#00c853}{\text{FunViz}}$

FunViz က ROS 2 robot data များကို browser ထဲတွင် 2D/3D ပုံဖော်ပြသည့် React application ဖြစ်သည်။ `rosbridge_server` မှတစ်ဆင့် ROS 2 နှင့် WebSocket ချိတ်ဆက်ပြီး map၊ LiDAR၊ odometry နှင့် TF data များကို renender လုပ်တယ်

## $\color{red}{\text{လိုအပ်ချက်များ}}$

- Node.js နှင့် npm
- ROS 2 ပါဝင်သော environment
- ROS 2 workspace ထဲတွင် `rosbridge_server` package တပ်ဆင်ထားခြင်း
- Data ကြည့်ရန် ROS topics များ ထုတ်လွှင့်နေသော robot သို့မဟုတ် simulator

## $\color{red}{\text{စတင်အသုံးပြုခြင်း}}$

Terminal တစ်ခုတွင် project directory ထဲမှ web application ကို စတင်ပါ။

```
$your_ws
```

```bash
# // cd /home/zyme/ros_ws/funviz/src/funviz
npm install
npm start
```

Browser တွင် `http://localhost:3000` ကို ဖွင့်ပါ။

ROS 2 environment ကို source လုပ်ထားသော အခြား terminal တစ်ခုတွင် WebSocket server ကို စတင်ပါ။

```bash
ros2 launch rosbridge_server rosbridge_websocket_launch.xml
```

ပုံမှန်အားဖြင့် app သည် လက်ရှိ host ၏ port `9090` ကို အသုံးပြုပြီး `ws://<host>:9090` သို့ ချိတ်ဆက်သည်။ Browser နှင့် ROS bridge သည် စက်မတူပါက bridge host နှင့် port ကို မှန်ကန်စွာ ရောက်ရှိနိုင်ကြောင်း စစ်ဆေးပါ။ URL ကို သတ်မှတ်လိုပါက project root တွင် `.env.local` ဖိုင်ဖန်တီးပြီး အောက်ပါအတိုင်း ထည့်ပါ။

```dotenv
REACT_APP_ROSBRIDGE_URL=ws://192.168.1.20:9090
```

URL ထဲက `192.168.1.20` ကို သင့် rosbridge server ၏ host ဖြင့် အစားထိုးပါ။ `.env.local` ပြင်ဆင်ပြီးနောက် `npm start` ကို ပြန်စတင်ပါ။

## $\color{red}{\text{လုပ်ဆောင်ချက်များ}}$

- ROS 2 map၊ LiDAR point cloud၊ odometry နှင့် TF frame များကို visualizer ထဲတွင် ပြသသည်။
- Mouse ဖြင့် drag လုပ်၍ မြင်ကွင်းကို လှည့်နိုင်ပြီး scroll လုပ်၍ zoom ပြုလုပ်နိုင်သည်။ Touchscreen တွင် လက်တစ်ချောင်းဖြင့် လှည့်ခြင်း၊ လက်နှစ်ချောင်းဖြင့် zoom နှင့် လက်သုံးချောင်းဖြင့် pan ပြုလုပ်နိုင်သည်။
- `Go Pose` ကို ရွေးပြီး map ပေါ်တွင် drag လုပ်ကာ နေရာနှင့် ဦးတည်ရာ သတ်မှတ်၍ `/navigate_to_pose` action သို့ပို့နိုင်သည်။ Nav2 နှင့် rosbridge action support လိုအပ်သည်။
- `Create Point` ဖြင့် map ပေါ်တွင် အမည်ပေးထားသော position များ သိမ်းနိုင်သည်။ သိမ်းထားသော point ကို ရွေးလျှင် `/navigate_to_pose` သို့ပို့ပြီး browser `localStorage` တွင် JSON အဖြစ် သိမ်းထားသည်။ တစ်ခုချင်းဖျက်ခြင်းနှင့် အားလုံးရှင်းခြင်းကိုလည်း ပြုလုပ်နိုင်သည်။
- ဘယ်ဘက် panel မှ `Navigation`, `Mapping`, `Remapping` mode များကို `/change_mode` topic သို့ တောင်းဆိုနိုင်သည်။ ထို mode များကို လက်ခံကိုင်တွယ်ပေးမည့် ROS node သည် သီးခြားလိုအပ်သည်။
- Virtual joystick ဖြင့် `geometry_msgs/msg/Twist` command များကို ထုတ်လွှင့်နိုင်သည်။ အသုံးမပြုမီ velocity topic နှင့် robot ကိုက်ညီကြောင်း စစ်ဆေးပါ။
- `Programming session` တွင် JavaScript canvas sketch နှင့် ESP32 Arduino code ရေးသား၊ browser ထဲတွင် သိမ်းဆည်း၊ `.js` သို့မဟုတ် `.ino` ဖိုင်အဖြစ် download လုပ်နိုင်သည်။

## $\color{red}{\text{ROS topic များ}}$

မူလ topic အမည်များမှာ အောက်ပါအတိုင်းဖြစ်သည်။

| အသုံးပြုမှု | မူလ topic | Message type |
|---|---|---|
| Map | `/map` | `nav_msgs/msg/OccupancyGrid` |
| LiDAR scan | `/scan` | `sensor_msgs/msg/LaserScan` |
| Odometry | `/odom` | `nav_msgs/msg/Odometry` |
| TF | `/tf` | `tf2_msgs/TFMessage` |
| Static TF | `/tf_static` | `tf2_msgs/TFMessage` |
| Velocity command | `/cmd_vel` | `geometry_msgs/msg/Twist` |
| Initial pose | `/initialpose` | `geometry_msgs/msg/PoseWithCovarianceStamped` |
| Navigation path | `/plan` | `nav_msgs/msg/Path` |

`Advanced` ကိုဖွင့်ပြီး fixed frame နှင့် topic များကို ပြင်နိုင်သည်။ `Refresh available topics` ဖြင့် ROS မှ ရရှိနိုင်သော topic များကို ရှာဖွေပြီး `Apply topics` ဖြင့် အသုံးပြုမည့် topic များ သတ်မှတ်ပါ။ ရွေးချယ်မှုများကို browser `localStorage` ထဲတွင် သိမ်းထားသည်။

`Go Pose` ဖြင့် `/navigate_to_pose` သို့ goal ပို့နိုင်ပြီး `Initial Pose` ဖြင့် map ပေါ် drag လုပ်ကာ သတ်မှတ်ထားသော initial pose topic သို့ pose ပို့နိုင်သည်။ `Draw Path` တွင် map ပေါ် waypoint များနှိပ်ထည့်ပြီး `Send Path` ကိုနှိပ်ပါက `/follow_waypoints` action သို့ပို့သည်။

`Send Path` options တွင် loop count သတ်မှတ်နိုင်သည်။ `1` သည် path တစ်ကြိမ်သွားခြင်းဖြစ်ပြီး `Infinite` ကိုရွေးပါက အဆုံးမရှိ patrol လုပ်ရန် ရည်ရွယ်ထားသည်။ လုပ်ဆောင်နေစဉ် `Stop Path` ကိုနှိပ်၍ action ကို cancel လုပ်နိုင်သည်။

`Navigation path` topic မှ `nav_msgs/msg/Path` လက်ခံရရှိပါက လက်ရှိ ROS path ကို map ပေါ်တွင် cyan line ဖြင့် ပြသည်။ ပုံမှန် topic သည် `/plan` ဖြစ်ပြီး Advanced ထဲတွင် topic အမည်ကို ပြောင်းနိုင်သည်။

## $\color{red}{\text{အသုံးဝင်သော command များ}}$

```bash
# Development server
npm start

# Production build
npm run build

# Test runner
npm test
```

## $\color{red}{\text{အခက်အခဲဖြေရှင်းခြင်း}}$

- `DISCONNECTED` ပြနေပါက `rosbridge_websocket` စတင်ထားခြင်း၊ host/port မှန်ကန်ခြင်းနှင့် browser မှ server သို့ network ချိတ်ဆက်နိုင်ခြင်းကို စစ်ဆေးပါ။
- `WAITING FOR MAP` ပြနေပါက `Advanced` ထဲရှိ map topic ကို စစ်ဆေးပြီး ထို topic တွင် `nav_msgs/msg/OccupancyGrid` ထုတ်လွှင့်နေကြောင်း အတည်ပြုပါ။
- Map နှင့် robot frame များ တစ်နေရာတည်း မပေါ်ပါက `Fixed frame`၊ `/tf`၊ `/tf_static` နှင့် odometry topic များ မှန်ကန်ကြောင်း စစ်ဆေးပါ။
- Joystick command များသည် robot ကို ရွေ့စေနိုင်သည်။ လက်တွေ့ robot နှင့် ချိတ်မီ velocity topic ကို စစ်ဆေးပြီး လုံခြုံသော စမ်းသပ်ပတ်ဝန်းကျင်တွင်သာ အသုံးပြုပါ။



References:
- [package.json](./package.json)
- [ROS bridge connection](./src/context/RosContext.js)
- [Default ROS topics](./src/context/TopicsContext.js)
- [Visualizer and navigation controls](./src/App.js)
- [Operating modes and topic settings](./src/components/NavPanel.js)
- [Programming session](./src/pages/ProgrammingSession.js)



-- TODO

- mode change အတွက် robot backend အသစ်ရေးရန်။(srv or topic?)
- **Warning:** Create Point များနှင့် Virtual Wall များကို လက်ရှိ browser `localStorage` ထဲတွင်သာ သိမ်းထားသည် (`funviz.savedPositions` နှင့် `funviz.virtualWalls`)။ Project folder ထဲသို့ JSON file အဖြစ် မသိမ်းသေးပါ။ Browser ၏ site data ကိုရှင်းလင်းခြင်း သို့မဟုတ် အခြား browser/profile သုံးခြင်းကြောင့် သိမ်းထားသော data များ ပျောက်နိုင်သည်။ အမြဲတမ်း JSON file persistence အတွက် backend သို့မဟုတ် import/export လုပ်ဆောင်ချက် ထည့်ရန်။
